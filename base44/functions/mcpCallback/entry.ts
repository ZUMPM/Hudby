import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { exchangeCodeForToken, mcpListTools } from '../../shared/mcpClient.ts';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { code, state } = body;

    if (!code || !state) return Response.json({ error: 'Missing code or state' }, { status: 400 });

    // Find the OAuth session
    const sessionPage = await base44.asServiceRole.entities.OAuthSession.filter(
      { user_id: user.id, state, status: 'pending' },
      { limit: 1 }
    );
    const session = sessionPage.items?.[0];

    if (!session) {
      return Response.json({ error: 'Invalid or expired authorization session' }, { status: 400 });
    }

    // Check expiry
    if (new Date(session.expires_at) < new Date()) {
      await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: 'expired' });
      return Response.json({ error: 'Authorization session expired. Please try connecting again.' }, { status: 400 });
    }

    // Exchange code for token
    let tokenResponse;
    try {
      tokenResponse = await exchangeCodeForToken(
        session.auth_metadata,
        code,
        session.redirect_uri,
        session.code_verifier,
        session.client_id,
        session.client_secret
      );
    } catch (e) {
      await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: 'failed' });
      return Response.json({ error: `Token exchange failed: ${e.message}` }, { status: 400 });
    }

    if (!tokenResponse.access_token) {
      await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: 'failed' });
      return Response.json({ error: 'No access token received from provider' }, { status: 400 });
    }

    // Discover tools from the MCP server
    let tools = [];
    try {
      tools = await mcpListTools(session.provider_url, tokenResponse.access_token);
    } catch (e) {
      console.warn('[mcpCallback] Tool discovery failed:', e.message);
    }

    // Create the connection (no secrets stored here)
    const connection = await base44.asServiceRole.entities.ConnectorConnection.create({
      user_id: user.id,
      provider_id: session.provider_id,
      provider_name: session.display_name,
      provider_url: session.provider_url,
      description: session.description,
      favicon_url: session.favicon_url,
      category: session.category,
      status: 'connected',
      auth_type: 'oauth',
      tools,
      permission_mode: 'ask',
      is_custom: !session.category,
    });

    // Store credentials separately (user cannot read this entity)
    const expiresAt = tokenResponse.expires_in
      ? new Date(Date.now() + tokenResponse.expires_in * 1000).toISOString()
      : null;

    await base44.asServiceRole.entities.ConnectorCredentials.create({
      user_id: user.id,
      connection_id: connection.id,
      access_token: tokenResponse.access_token,
      refresh_token: tokenResponse.refresh_token || '',
      token_expires_at: expiresAt,
      client_id: session.client_id,
      client_secret: session.client_secret,
      auth_metadata: session.auth_metadata,
    });

    // Mark session as completed
    await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: 'completed' });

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