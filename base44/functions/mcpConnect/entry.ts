import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import {
  mcpInitialize, discoverOAuthMetadata, dynamicClientRegister,
  generateCodeVerifier, generateCodeChallenge, generateState,
  buildAuthUrl, isUrlSafe, mcpListTools,
} from '../../shared/mcpClient.ts';
import { getProviderById, REDIRECT_URI, faviconUrl } from '../../shared/connectorCatalog.ts';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { provider_id, provider_url, display_name, description, client_id, client_secret, api_key, scopes } = body;

    // Resolve provider from catalog
    let serverUrl = provider_url;
    let favicon = '';
    let category = '';
    let name = display_name || provider_id;
    let desc = description || '';
    let providerAuthType = 'oauth';
    let providerDocsUrl = '';
    let providerSetupInstructions = '';

    if (provider_id && !provider_url) {
      const provider = getProviderById(provider_id);
      if (!provider) return Response.json({ error: 'Unknown provider' }, { status: 400 });
      serverUrl = provider.mcp_url || '';
      favicon = faviconUrl(provider.domain);
      category = provider.category;
      name = provider.name;
      desc = provider.description;
      providerAuthType = provider.auth_type;
      providerDocsUrl = provider.docs_url;
      providerSetupInstructions = provider.setup_instructions || '';
    }

    // If no server URL, the user needs to provide a custom MCP server URL
    if (!serverUrl) {
      return Response.json({
        setup_required: true,
        needs_server_url: true,
        auth_type: 'api_key',
        provider_name: name,
        docs_url: providerDocsUrl,
        setup_instructions: providerSetupInstructions || `${name} does not have a remote MCP server yet. If you have a custom MCP server URL, enter it below along with your API key.`,
      });
    }

    if (!isUrlSafe(serverUrl)) return Response.json({ error: 'Invalid or unsafe server URL' }, { status: 400 });

    // ─── API Key / Bearer auth ───
    if (providerAuthType === 'api_key' || providerAuthType === 'bearer') {
      if (!api_key) {
        return Response.json({
          setup_required: true,
          auth_type: 'api_key',
          provider_name: name,
          docs_url: providerDocsUrl,
          setup_instructions: providerSetupInstructions,
        });
      }

      // Test the connection and discover tools
      let tools = [];
      try {
        const initResult = await mcpInitialize(serverUrl, api_key);
        if (initResult.needsAuth) {
          return Response.json({ error: 'This server requires OAuth, not an API key. Use the OAuth flow instead.' }, { status: 400 });
        }
        tools = await mcpListTools(serverUrl, '', `Bearer ${api_key}`);
      } catch (e) {
        return Response.json({ error: `Connection test failed: ${e.message}` }, { status: 502 });
      }

      const connection = await base44.asServiceRole.entities.ConnectorConnection.create({
        user_id: user.id,
        provider_id: provider_id || `custom_${Date.now()}`,
        provider_name: name,
        provider_url: serverUrl,
        description: desc,
        favicon_url: favicon,
        category,
        status: 'connected',
        auth_type: 'api_key',
        tools,
        permission_mode: 'ask',
        is_custom: !provider_id,
      });

      await base44.asServiceRole.entities.ConnectorCredentials.create({
        user_id: user.id,
        connection_id: connection.id,
        access_token: api_key,
        auth_header: `Bearer ${api_key}`,
      });

      return Response.json({ success: true, connection_id: connection.id, tools_discovered: tools.length });
    }

    // ─── OAuth flow ───
    // Try to initialize the MCP server
    let initResult;
    try {
      initResult = await mcpInitialize(serverUrl);
    } catch (e) {
      return Response.json({ error: `Failed to connect to MCP server: ${e.message}` }, { status: 502 });
    }

    // If no auth needed, create connection directly
    if (!initResult.needsAuth) {
      try {
        const tools = await mcpListTools(serverUrl, '');
        const connection = await base44.asServiceRole.entities.ConnectorConnection.create({
          user_id: user.id,
          provider_id: provider_id || `custom_${Date.now()}`,
          provider_name: name,
          provider_url: serverUrl,
          description: desc,
          favicon_url: favicon,
          category,
          status: 'connected',
          auth_type: 'none',
          tools,
          permission_mode: 'ask',
          is_custom: !provider_id,
        });
        return Response.json({ success: true, connection_id: connection.id, no_auth: true, tools: tools.length });
      } catch (e) {
        return Response.json({ error: `Connected but tool discovery failed: ${e.message}` }, { status: 502 });
      }
    }

    // Discover OAuth metadata
    let metadata;
    try {
      metadata = await discoverOAuthMetadata(serverUrl, initResult.metadataUrl);
    } catch (e) {
      return Response.json({
        error: 'OAuth metadata discovery failed. This server may need manual configuration.',
        setup_required: true,
        auth_type: 'oauth',
        provider_name: name,
        docs_url: providerDocsUrl,
        setup_instructions: providerSetupInstructions,
        details: e.message,
      }, { status: 400 });
    }

    // Determine client credentials — use provided ones, or try DCR
    let finalClientId = client_id || '';
    let finalClientSecret = client_secret || '';

    if (!finalClientId) {
      // Try DCR first (zero-click for servers that support it)
      if (metadata.registration_endpoint) {
        try {
          const reg = await dynamicClientRegister(metadata.registration_endpoint, REDIRECT_URI);
          finalClientId = reg.client_id;
          finalClientSecret = reg.client_secret || '';
        } catch {
          // DCR failed — fall through to check pre-registered credentials
        }
      }

      // Check for pre-registered OAuth credentials stored as an app secret
      // This lets you register an OAuth app with each provider once, and all
      // users get zero-click OAuth without entering keys themselves.
      if (!finalClientId) {
        try {
          const oauthCredsSecret = secrets.get('MCP_OAUTH_CREDENTIALS');
          if (oauthCredsSecret) {
            const allCreds = JSON.parse(oauthCredsSecret);
            const providerCreds = allCreds[provider_id || ''];
            if (providerCreds?.client_id) {
              finalClientId = providerCreds.client_id;
              finalClientSecret = providerCreds.client_secret || '';
            }
          }
        } catch {
          // Secret not set or invalid JSON — fall through
        }
      }

      // If still no client_id, ask the user to enter their own credentials
      if (!finalClientId) {
        return Response.json({
          setup_required: true,
          auth_type: 'oauth',
          provider_name: name,
          docs_url: providerDocsUrl,
          setup_instructions: providerSetupInstructions || `${name} requires a pre-registered OAuth application. Create one at the provider's developer portal, set the redirect URI to your app URL, and enter the client ID and secret below.`,
          oauth_metadata: {
            authorization_endpoint: metadata.authorization_endpoint,
            token_endpoint: metadata.token_endpoint,
            scopes: metadata.scopes_supported || [],
          },
        });
      }
    }

    // Generate PKCE and state
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = await generateCodeChallenge(codeVerifier);
    const state = generateState();

    // Store OAuth session
    await base44.asServiceRole.entities.OAuthSession.create({
      user_id: user.id,
      provider_id: provider_id || `custom_${Date.now()}`,
      provider_url: serverUrl,
      display_name: name,
      description: desc,
      favicon_url: favicon,
      category,
      state,
      code_verifier: codeVerifier,
      code_challenge: codeChallenge,
      auth_metadata: metadata,
      client_id: finalClientId,
      client_secret: finalClientSecret,
      redirect_uri: REDIRECT_URI,
      status: 'pending',
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });

    // Build authorization URL
    const scopeParam = scopes || (metadata.scopes_supported ? metadata.scopes_supported.join(' ') : '');
    const authUrl = buildAuthUrl(metadata, finalClientId, REDIRECT_URI, state, codeChallenge, scopeParam);

    return Response.json({ authorization_url: authUrl });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}