import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import {
  mcpListTools, mcpCallTool, mcpPing, mcpInitialize,
  refreshAccessToken, isUrlSafe,
} from '../../shared/mcpClient.ts';
import { getProviderById, faviconUrl } from '../../shared/connectorCatalog.ts';

async function getCredentials(base44, connectionId: string) {
  const page = await base44.asServiceRole.entities.ConnectorCredentials.filter(
    { connection_id: connectionId },
    { limit: 1 }
  );
  return page.items?.[0] || null;
}

async function refreshIfNeeded(base44, cred: any) {
  if (!cred.token_expires_at || !cred.refresh_token) return cred;
  const expires = new Date(cred.token_expires_at);
  // Refresh if token expires within 5 minutes
  if (expires.getTime() - Date.now() > 5 * 60 * 1000) return cred;

  try {
    const refreshed = await refreshAccessToken(
      cred.auth_metadata,
      cred.refresh_token,
      cred.client_id,
      cred.client_secret
    );
    const newExpires = refreshed.expires_in
      ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString()
      : null;
    await base44.asServiceRole.entities.ConnectorCredentials.update(cred.id, {
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token || cred.refresh_token,
      token_expires_at: newExpires,
    });
    return { ...cred, access_token: refreshed.access_token, token_expires_at: newExpires };
  } catch (e) {
    console.warn('[mcpManage] Token refresh failed:', e.message);
    return cred;
  }
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action } = body;

    switch (action) {
      // ─── Discover tools from a connected MCP server ───
      case 'discover': {
        const { connection_id } = body;
        const connPage = await base44.entities.ConnectorConnection.filter(
          { id: connection_id, user_id: user.id },
          { limit: 1 }
        );
        const conn = connPage.items?.[0];
        if (!conn) return Response.json({ error: 'Connection not found' }, { status: 404 });

        const cred = await getCredentials(base44, connection_id);
        if (!cred) return Response.json({ error: 'Credentials not found' }, { status: 404 });

        const refreshedCred = await refreshIfNeeded(base44, cred);
        const authHeader = cred.auth_header || `Bearer ${refreshedCred.access_token}`;

        try {
          const tools = await mcpListTools(conn.provider_url, '', authHeader);
          await base44.asServiceRole.entities.ConnectorConnection.update(connection_id, {
            tools, status: 'connected', error_message: '',
          });
          return Response.json({ success: true, tools });
        } catch (e) {
          await base44.asServiceRole.entities.ConnectorConnection.update(connection_id, {
            status: 'error', error_message: e.message,
          });
          return Response.json({ error: e.message }, { status: 502 });
        }
      }

      // ─── Execute a tool on a connected MCP server ───
      case 'execute': {
        const { connection_id, tool_name, arguments: toolArgs, approved } = body;
        const connPage = await base44.entities.ConnectorConnection.filter(
          { id: connection_id, user_id: user.id },
          { limit: 1 }
        );
        const conn = connPage.items?.[0];
        if (!conn) return Response.json({ error: 'Connection not found' }, { status: 404 });

        // Permission check (unless explicitly approved from chat)
        if (!approved) {
          if (conn.permission_mode === 'deny_all') {
            return Response.json({ error: 'This integration is set to Deny all. Tool execution blocked.' }, { status: 403 });
          }
          const toolOverride = conn.tool_overrides?.[tool_name];
          if (toolOverride === 'deny') {
            return Response.json({ error: 'This tool is denied by your settings.' }, { status: 403 });
          }
          if (conn.permission_mode === 'ask' && toolOverride !== 'allow') {
            return Response.json({
              requires_approval: true,
              tool_name,
              arguments: toolArgs,
              connection_id,
              provider_name: conn.provider_name,
            }, { status: 202 });
          }
        }

        const cred = await getCredentials(base44, connection_id);
        if (!cred) return Response.json({ error: 'Credentials not found' }, { status: 404 });

        const refreshedCred = await refreshIfNeeded(base44, cred);
        const authHeader = cred.auth_header || `Bearer ${refreshedCred.access_token}`;

        try {
          const result = await mcpCallTool(conn.provider_url, '', tool_name, toolArgs, authHeader);
          return Response.json({ success: true, result });
        } catch (e) {
          return Response.json({ error: e.message }, { status: 502 });
        }
      }

      // ─── Test a connection ───
      case 'test': {
        const { connection_id } = body;
        const connPage = await base44.entities.ConnectorConnection.filter(
          { id: connection_id, user_id: user.id },
          { limit: 1 }
        );
        const conn = connPage.items?.[0];
        if (!conn) return Response.json({ error: 'Connection not found' }, { status: 404 });

        const cred = await getCredentials(base44, connection_id);
        if (!cred) return Response.json({ error: 'Credentials not found' }, { status: 404 });

        const refreshedCred = await refreshIfNeeded(base44, cred);
        const authHeader = cred.auth_header || `Bearer ${refreshedCred.access_token}`;

        try {
          await mcpPing(conn.provider_url, '', authHeader);
          await base44.asServiceRole.entities.ConnectorConnection.update(connection_id, {
            last_tested_at: new Date().toISOString(),
            last_test_result: 'success',
            status: 'connected',
            error_message: '',
          });
          return Response.json({ success: true, status: 'connected' });
        } catch (e) {
          await base44.asServiceRole.entities.ConnectorConnection.update(connection_id, {
            last_tested_at: new Date().toISOString(),
            last_test_result: 'failed',
            error_message: e.message,
          });
          return Response.json({ success: false, error: e.message });
        }
      }

      // ─── Disconnect (delete connection + credentials) ───
      case 'disconnect': {
        const { connection_id } = body;
        const connPage = await base44.entities.ConnectorConnection.filter(
          { id: connection_id, user_id: user.id },
          { limit: 1 }
        );
        if (!connPage.items?.[0]) return Response.json({ error: 'Connection not found' }, { status: 404 });

        await base44.asServiceRole.entities.ConnectorCredentials.deleteMany({ connection_id });
        await base44.asServiceRole.entities.ConnectorConnection.delete(connection_id);
        return Response.json({ success: true });
      }

      // ─── Update permission mode ───
      case 'update_permission': {
        const { connection_id, permission_mode } = body;
        const connPage = await base44.entities.ConnectorConnection.filter(
          { id: connection_id, user_id: user.id },
          { limit: 1 }
        );
        if (!connPage.items?.[0]) return Response.json({ error: 'Connection not found' }, { status: 404 });

        await base44.asServiceRole.entities.ConnectorConnection.update(connection_id, { permission_mode });
        return Response.json({ success: true });
      }

      // ─── Update per-tool override ───
      case 'update_tool_override': {
        const { connection_id, tool_name, permission } = body;
        const connPage = await base44.entities.ConnectorConnection.filter(
          { id: connection_id, user_id: user.id },
          { limit: 1 }
        );
        const conn = connPage.items?.[0];
        if (!conn) return Response.json({ error: 'Connection not found' }, { status: 404 });

        const overrides = { ...(conn.tool_overrides || {}) };
        if (permission === 'deny') overrides[tool_name] = 'deny';
        else if (permission === 'allow') overrides[tool_name] = 'allow';
        else delete overrides[tool_name];

        await base44.asServiceRole.entities.ConnectorConnection.update(connection_id, { tool_overrides: overrides });
        return Response.json({ success: true });
      }

      // ─── Connect a custom MCP server with a bearer/api-key token ───
      case 'connect_custom': {
        const { server_url, token, display_name, description, auth_type } = body;

        if (!server_url || !token) return Response.json({ error: 'Server URL and token are required' }, { status: 400 });
        if (!isUrlSafe(server_url)) return Response.json({ error: 'Invalid or unsafe server URL' }, { status: 400 });

        let domain = '';
        try { domain = new URL(server_url).hostname; } catch {}

        // Test the connection
        let tools = [];
        try {
          const initResult = await mcpInitialize(server_url, token);
          if (initResult.needsAuth) {
            return Response.json({ error: 'This server requires OAuth. Use the OAuth connect flow instead.' }, { status: 400 });
          }
          tools = await mcpListTools(server_url, '', `Bearer ${token}`);
        } catch (e) {
          return Response.json({ error: `Connection test failed: ${e.message}` }, { status: 400 });
        }

        const providerId = `custom_${Date.now()}`;
        const connection = await base44.asServiceRole.entities.ConnectorConnection.create({
          user_id: user.id,
          provider_id: providerId,
          provider_name: display_name || 'Custom Connector',
          provider_url: server_url,
          description: description || '',
          favicon_url: faviconUrl(domain),
          category: 'Custom',
          status: 'connected',
          auth_type: auth_type || 'bearer',
          tools,
          permission_mode: 'ask',
          is_custom: true,
        });

        await base44.asServiceRole.entities.ConnectorCredentials.create({
          user_id: user.id,
          connection_id: connection.id,
          access_token: token,
          auth_header: `Bearer ${token}`,
        });

        return Response.json({ success: true, connection_id: connection.id, tools_discovered: tools.length });
      }

      default:
        return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}