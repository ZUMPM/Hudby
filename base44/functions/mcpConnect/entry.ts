import { createClientFromRequest } from 'hudby:supabase-compat';
import { createClient as createAdminClient } from 'npm:@supabase/supabase-js@2.118.0';
import { accountAccessErrorResponse, requireMfaForRequest } from '../../shared/mfa.ts';
import { secrets } from 'hudby:runtime';
import {
  mcpInitialize, discoverAuthServer, generateCodeVerifier, generateCodeChallenge,
  generateState, buildAuthUrl, isUrlSafe, mcpListTools, pickTokenAuthMethod,
  isOAuthClientRecognized,
} from '../../shared/mcpClient.ts';
import { getProviderById, REDIRECT_URI, faviconUrl } from '../../shared/connectorCatalog.ts';
import { resolveClient, markVerified, recordFailure, forgetDcrClient } from '../../shared/oauthApps.ts';

// Connect flow — detects the real auth method from the live MCP server:
//   public server → connect directly
//   OAuth → stored app / automatic registration (DCR) / CIMD → redirect to the provider's sign-in
//   OAuth without automatic registration → explain exactly what's missing (admin registers an app once)
//   bearer without OAuth metadata, or user-supplied key → personal API key
export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    await requireMfaForRequest(user.id, req);

    const { provider_id, provider_url, display_name, description, api_key, reset_oauth_registration } = await req.json();
    let provider = provider_id ? getProviderById(provider_id) : undefined;
    if (provider_id && !provider) return Response.json({ error: 'Unknown provider' }, { status: 400 });

    // Platform-managed connector overrides are global, server-authoritative and never
    // applied to GitHub. Existing connection and credential records are not modified.
    if (provider && provider.id !== 'github') {
      const supabaseUrl = Deno.env.get('SUPABASE_URL');
      const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
      if (!supabaseUrl || !serviceRoleKey) {
        return Response.json({ error: 'Connector settings are temporarily unavailable.' }, { status: 503 });
      }
      const adminDb = createAdminClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: override, error: overrideError } = await adminDb
        .from('admin_connector_overrides')
        .select('name,description,category,server_url,docs_url,setup_instructions,is_deleted')
        .eq('provider_id', provider.id)
        .maybeSingle();
      if (overrideError) {
        console.error('[mcpConnect] Unable to load platform connector settings:', overrideError);
        return Response.json({ error: 'Connector settings are temporarily unavailable.' }, { status: 503 });
      }
      if (override?.is_deleted) {
        return Response.json({ error: 'This integration is currently unavailable.' }, { status: 410 });
      }
      if (override) {
        let domain = provider.domain;
        try { if (override.server_url) domain = new URL(override.server_url).hostname; } catch { /* validated on write */ }
        provider = {
          ...provider,
          name: override.name || provider.name,
          description: override.description ?? provider.description,
          category: override.category || provider.category,
          mcp_url: override.server_url || null,
          docs_url: override.docs_url ?? provider.docs_url,
          setup_instructions: override.setup_instructions ?? provider.setup_instructions,
          domain,
        };
      }
    }

    const serverUrl = String(provider ? (provider.mcp_url || provider_url || '') : (provider_url || '')).trim();
    const name = provider?.name || display_name || 'Custom connector';
    const docsUrl = provider?.docs_url || '';
    const instructions = provider?.setup_instructions || '';

    if (!serverUrl) {
      const isOAuth = provider?.auth_type === 'oauth';
      return Response.json({
        setup_required: true, needs_server_url: true, auth_type: isOAuth ? 'oauth' : 'api_key',
        provider_name: name, docs_url: docsUrl,
        missing: isOAuth
          ? `${name} needs your workspace or site URL. The sign-in will happen automatically via OAuth.`
          : `${name} has no official remote MCP server, so you need your own MCP server URL plus a key.`,
        setup_instructions: instructions,
      });
    }
    if (!isUrlSafe(serverUrl)) return Response.json({ error: 'Invalid or unsafe server URL' }, { status: 400 });

    const saveConnection = async (authType, tools, cred) => {
      const connection = await base44.asServiceRole.entities.ConnectorConnection.create({
        user_id: user.id,
        provider_id: provider?.id || `custom_${Date.now()}`,
        provider_name: name,
        provider_url: serverUrl,
        description: provider?.description || description || '',
        favicon_url: provider ? faviconUrl(provider.domain) : '',
        category: provider?.category || '',
        status: 'connected',
        auth_type: authType,
        tools,
        permission_mode: 'ask',
        is_custom: !provider,
      });
      if (cred) {
        await base44.asServiceRole.entities.ConnectorCredentials.create({ user_id: user.id, connection_id: connection.id, ...cred });
      }
      if (provider) await markVerified(base44, provider.id);
      return Response.json({ success: true, connection_id: connection.id, tools_discovered: tools.length });
    };

    // ─── Personal API key / access token supplied by the user ───
    if (api_key) {
      const key = String(api_key).trim();
      let tools;
      try {
        const init = await mcpInitialize(serverUrl, key);
        if (init.needsAuth) {
          if (provider) await recordFailure(base44, provider.id, 'A personal key was rejected by the server');
          return Response.json({ error: `${name} rejected this key. Check that it's valid and has the permissions its MCP server needs.` }, { status: 400 });
        }
        tools = await mcpListTools(serverUrl, key);
      } catch (e) {
        return Response.json({ error: `Couldn't connect to ${name}: ${e.message}` }, { status: 502 });
      }
      return await saveConnection('api_key', tools, { access_token: key, auth_header: `Bearer ${key}` });
    }

    // Netlify OAuth has been retired. Existing connection records are preserved,
    // but no new Netlify OAuth sessions can be created.
    if (provider?.id === 'netlify') {
      return Response.json({ error: 'Netlify integration has been retired. Connect a supported provider instead.' }, { status: 410 });
    }

    // ─── Probe the server ───
    let init;
    try {
      init = await mcpInitialize(serverUrl);
    } catch (e) {
      if (provider) await recordFailure(base44, provider.id, e.message);
      return Response.json({ error: `${name}'s MCP server didn't respond correctly: ${e.message}` }, { status: 502 });
    }

    // Some servers answer `initialize` publicly but need a sign-in to list or run tools —
    // those (flagged in the catalog, or rejecting tool discovery) go through OAuth below.
    if (!init.needsAuth && !provider?.requires_signin) {
      try {
        const tools = await mcpListTools(serverUrl, '');
        return await saveConnection('none', tools, null);
      } catch (e) {
        if (!/\b(401|403)\b|unauthori[sz]ed|authenticat/i.test(e.message)) {
          return Response.json({ error: `Connected, but tool discovery failed: ${e.message}` }, { status: 502 });
        }
      }
    }

    let auth;
    try {
      auth = await discoverAuthServer(serverUrl, init.metadataUrl);
    } catch {
      return Response.json({
        setup_required: true, auth_type: 'api_key', provider_name: name, docs_url: docsUrl,
        missing: `${name}'s MCP server requires a key but doesn't publish an OAuth sign-in, so it needs your personal API key or access token.`,
        setup_instructions: instructions,
      });
    }

    // ─── OAuth: find or create the app-level client ───
    const appKey = provider ? provider.id : `custom:${auth.issuer}`;

    // Check for pre-configured secrets (one-click OAuth) — e.g., GitHub
    let client = null;
    if (provider?.id === 'github') {
      const ghClientId = secrets.get('GITHUB_CLIENT_ID');
      const ghClientSecret = secrets.get('GITHUB_CLIENT_SECRET');
      if (ghClientId && ghClientSecret) {
        client = {
          key: 'github',
          client_id: ghClientId,
          client_secret: ghClientSecret,
          token_auth_method: pickTokenAuthMethod(auth.metadata, true),
          source: 'manual',
        };
      }
    }

    if (reset_oauth_registration && provider?.id === 'supabase') {
      // OAuthApp is shared across all users. Only an administrator may explicitly
      // delete that shared registration; normal users still get the automatic
      // provider-recognition check below, which repairs genuinely stale clients.
      if (user.role !== 'admin') {
        return Response.json({ error: 'Only an administrator can reset the shared Supabase OAuth registration.' }, { status: 403 });
      }
      await forgetDcrClient(base44, appKey);
    }

    if (!client) {
      const resolved = await resolveClient(base44, appKey, auth.metadata);
      client = resolved.client;
    }

    // Supabase hosted MCP registrations can become stale while still looking valid in our DB.
    // Check the authorize endpoint before reusing one; if it returns the known unrecognized-client
    // response, discard only that DCR registration and transparently create a fresh one.
    if (client && provider?.id === 'supabase' && client.source === 'dcr') {
      const recognized = await isOAuthClientRecognized(
        auth.metadata,
        client.client_id,
        REDIRECT_URI,
        auth.scopes.join(' '),
        auth.resource || '',
      );
      if (!recognized) {
        console.warn('[mcpConnect] Supabase DCR client is stale; registering a fresh client.');
        await forgetDcrClient(base44, appKey);
        const refreshed = await resolveClient(base44, appKey, auth.metadata);
        client = refreshed.client;
      }
    }

    if (!client) {
      const why = auth.metadata.registration_endpoint ? 'rejected automatic app registration' : "doesn't support automatic app registration";
      return Response.json({
        setup_required: true,
        app_registration: !!provider,
        is_admin: user.role === 'admin',
        auth_type: provider?.token_ok ? 'api_key' : 'oauth_app',
        provider_name: name,
        docs_url: docsUrl,
        redirect_uri: REDIRECT_URI,
        scopes: auth.scopes,
        missing: `${name}'s sign-in server (${auth.issuer}) ${why}, so an OAuth app has to be registered once in ${name}'s developer portal${provider?.token_ok ? '. Until then you can connect with a personal access token' : ''}.`,
        setup_instructions: provider?.token_ok ? instructions : '',
      });
    }

    const metadata = {
      ...auth.metadata,
      _client: { token_endpoint_auth_method: client.token_auth_method, resource: auth.resource, app_key: client.key, source: client.source },
    };
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = await generateCodeChallenge(codeVerifier);
    const state = generateState();

    await base44.asServiceRole.entities.OAuthSession.create({
      user_id: user.id,
      provider_id: provider?.id || `custom_${Date.now()}`,
      provider_url: serverUrl,
      display_name: name,
      description: provider?.description || description || '',
      favicon_url: provider ? faviconUrl(provider.domain) : '',
      category: provider?.category || '',
      state,
      code_verifier: codeVerifier,
      code_challenge: codeChallenge,
      auth_metadata: metadata,
      client_id: client.client_id,
      client_secret: client.client_secret,
      redirect_uri: REDIRECT_URI,
      status: 'pending',
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });

    const scope = init.scope || auth.scopes.join(' ');
    return Response.json({ authorization_url: buildAuthUrl(metadata, client.client_id, REDIRECT_URI, state, codeChallenge, scope) });
  } catch (error) {
    const accountError = accountAccessErrorResponse(error);
    if (accountError) return accountError;
    return Response.json({ error: error.message }, { status: 500 });
  }
}