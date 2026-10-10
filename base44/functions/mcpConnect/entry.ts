import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import {
  mcpInitialize, discoverOAuthMetadata, dynamicClientRegister,
  generateCodeVerifier, generateCodeChallenge, generateState,
  buildAuthUrl, isUrlSafe,
} from '../../shared/mcpClient.ts';
import { getProviderById, REDIRECT_URI, faviconUrl } from '../../shared/connectorCatalog.ts';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { provider_id, provider_url, display_name, description } = body;

    // Resolve provider URL and metadata
    let serverUrl = provider_url;
    let favicon = '';
    let category = '';
    let name = display_name || provider_id;
    let desc = description || '';

    if (provider_id && !provider_url) {
      const provider = getProviderById(provider_id);
      if (!provider) return Response.json({ error: 'Unknown provider' }, { status: 400 });
      if (!provider.mcp_url) return Response.json({ error: 'This provider does not have a remote MCP server', setup_required: true }, { status: 400 });
      serverUrl = provider.mcp_url;
      favicon = faviconUrl(provider.domain);
      category = provider.category;
      name = provider.name;
      desc = provider.description;
    }

    if (!serverUrl) return Response.json({ error: 'provider_id or provider_url is required' }, { status: 400 });
    if (!isUrlSafe(serverUrl)) return Response.json({ error: 'Invalid or unsafe server URL' }, { status: 400 });

    // Try to initialize the MCP server
    let initResult;
    try {
      initResult = await mcpInitialize(serverUrl);
    } catch (e) {
      return Response.json({ error: `Failed to connect to MCP server: ${e.message}` }, { status: 502 });
    }

    // If no auth needed, discover tools directly and create connection
    if (!initResult.needsAuth) {
      try {
        const { mcpListTools } = await import('../../shared/mcpClient.ts');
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
        error: 'This MCP server requires OAuth but did not provide discoverable authorization metadata. It may need manual client setup.',
        setup_required: true,
        details: e.message,
      }, { status: 400 });
    }

    // Dynamic Client Registration
    let clientId = '';
    let clientSecret = '';
    if (metadata.registration_endpoint) {
      try {
        const reg = await dynamicClientRegister(metadata.registration_endpoint, REDIRECT_URI);
        clientId = reg.client_id;
        clientSecret = reg.client_secret || '';
      } catch (e) {
        return Response.json({
          error: 'This MCP server requires a pre-registered OAuth application. Dynamic Client Registration is not supported.',
          setup_required: true,
          details: e.message,
        }, { status: 400 });
      }
    } else {
      return Response.json({
        error: 'This MCP server does not support Dynamic Client Registration. A pre-registered OAuth application is required.',
        setup_required: true,
      }, { status: 400 });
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
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: REDIRECT_URI,
      status: 'pending',
      expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    });

    // Build authorization URL
    const authUrl = buildAuthUrl(metadata, clientId, REDIRECT_URI, state, codeChallenge, metadata.scopes_supported?.join(' '));

    return Response.json({ authorization_url: authUrl });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}