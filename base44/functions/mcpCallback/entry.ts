import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { exchangeCodeForToken, mcpListTools } from '../../shared/mcpClient.ts';
import { getProviderById } from '../../shared/connectorCatalog.ts';
import { forgetDcrClient, markVerified, recordFailure } from '../../shared/oauthApps.ts';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);

    const { code, state, error: providerError, error_description } = await req.json();
    if (!state) return Response.json({ error: 'Missing state' }, { status: 400 });

    // The provider sent the user back with an error instead of a code (cancelled, refused, misconfigured).
    if (providerError) {
      const page = await base44.asServiceRole.entities.OAuthSession.filter({ state, status: 'pending' }, { limit: 1 });
      const s = page.items?.[0];
      const name = s?.display_name || 'The service';
      if (s) {
        await base44.asServiceRole.entities.OAuthSession.update(s.id, { status: 'failed' });
        const clientInfo = s.auth_metadata?._client || {};
        if (clientInfo.source === 'dcr' && /invalid_client|unauthorized_client|unrecognized client[_ ]id/i.test(`${providerError} ${error_description || ''}`)) {
          await forgetDcrClient(base44, clientInfo.app_key);
        }
        const id = getProviderById(s.provider_id)?.id;
        if (id) await recordFailure(base44, id, `Sign-in refused: ${providerError} ${error_description || ''}`.trim());
      }
      const why = providerError === 'access_denied'
        ? `${name} sign-in was cancelled or access wasn't granted.`
        : `${name} refused the sign-in: ${error_description || providerError}.`;
      return Response.json({ error: why, provider_error: providerError }, { status: 400 });
    }
    if (!code) return Response.json({ error: 'Missing authorization code' }, { status: 400 });

    // Look up the session by state alone — the state is a 32-byte random token that uniquely
    // identifies the OAuth flow. We don't require the caller to be authenticated because the
    // browser may not have re-established the auth session yet after returning from the provider.
    const sessionPage = await base44.asServiceRole.entities.OAuthSession.filter(
      { state, status: 'pending' },
      { limit: 1 }
    );
    const session = sessionPage.items?.[0];
    if (!session) return Response.json({ error: 'Invalid or expired authorization session' }, { status: 400 });

    if (new Date(session.expires_at) < new Date()) {
      await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: 'expired' });
      return Response.json({ error: 'Authorization session expired. Please try connecting again.' }, { status: 400 });
    }

    if (session.provider_id === 'netlify') {
      await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: 'failed' });
      return Response.json({ error: 'Netlify integration has been retired.' }, { status: 410 });
    }

    const catalogId = getProviderById(session.provider_id)?.id;
    const clientInfo = session.auth_metadata?._client || {};

    let tokenResponse;
    try {
      tokenResponse = await exchangeCodeForToken(
        session.auth_metadata, code, session.redirect_uri, clientInfo.direct_oauth ? '' : session.code_verifier, session.client_id, session.client_secret
      );
    } catch (e) {
      await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: 'failed' });
      // A stale auto-registered client is dropped so the next attempt registers a fresh one.
      if (clientInfo.source === 'dcr' && /invalid_client|unauthorized_client|unrecognized client[_ ]id/i.test(e.message)) {
        await forgetDcrClient(base44, clientInfo.app_key);
      }
      if (catalogId) await recordFailure(base44, catalogId, `Token exchange failed: ${e.message}`);
      return Response.json({ error: `${session.display_name} sign-in failed (${e.message}). Please try connecting again.` }, { status: 400 });
    }

    if (!tokenResponse.access_token) {
      await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: 'failed' });
      return Response.json({ error: 'No access token received from provider' }, { status: 400 });
    }

    // Legacy direct-OAuth providers may use tokens with their REST API rather than MCP tools,
    // so tool discovery is skipped and the connection is marked connected regardless.
    const directOAuth = !!clientInfo.direct_oauth;
    let tools = [];
    let toolError = '';
    if (!directOAuth) {
      try {
        tools = await mcpListTools(session.provider_url, tokenResponse.access_token);
      } catch (e) {
        toolError = e.message;
      }
    }

    const connection = await base44.asServiceRole.entities.ConnectorConnection.create({
      user_id: session.user_id,
      provider_id: session.provider_id,
      provider_name: session.display_name,
      provider_url: session.provider_url,
      description: session.description,
      favicon_url: session.favicon_url,
      category: session.category,
      status: (!directOAuth && toolError) ? 'error' : 'connected',
      error_message: (!directOAuth && toolError) ? `Signed in, but the server rejected tool discovery: ${toolError}` : '',
      auth_type: 'oauth',
      tools,
      permission_mode: 'ask',
      is_custom: !catalogId,
    });

    const expiresAt = tokenResponse.expires_in
      ? new Date(Date.now() + Number(tokenResponse.expires_in) * 1000).toISOString()
      : null;

    await base44.asServiceRole.entities.ConnectorCredentials.create({
      user_id: session.user_id,
      connection_id: connection.id,
      access_token: tokenResponse.access_token,
      refresh_token: tokenResponse.refresh_token || '',
      token_expires_at: expiresAt,
      client_id: session.client_id,
      client_secret: session.client_secret,
      auth_metadata: session.auth_metadata,
    });

    await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: 'completed' });

    if (!directOAuth && toolError) {
      if (catalogId) await recordFailure(base44, catalogId, toolError);
      return Response.json({ success: false, connection_id: connection.id, error: `Signed in to ${session.display_name}, but its server rejected tool discovery: ${toolError}` });
    }
    if (catalogId) await markVerified(base44, catalogId);

    return Response.json({
      success: true,
      connection_id: connection.id,
      provider_name: session.display_name,
      tools_discovered: tools.length,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}