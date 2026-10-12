// Shared DeepSeek + MCP tool execution for the chat and the code/builder flows.
// Used by deepseekChat (main chat) and codeBuilder (code + webapp builder) so the
// sanitization, credential, and tool-building logic lives in one place.

import { secrets } from 'base44:runtime';
import { mcpCallTool, mcpListTools, refreshAccessToken } from './mcpClient.ts';
import { extractUsage, addUsage, type TokenUsage } from './billing.ts';

const DEEPSEEK_API = 'https://api.deepseek.com/chat/completions';

// ─── Schema sanitization ───
// DeepSeek (OpenAI-compatible) rejects function names outside [a-zA-Z0-9_-] and
// parameter schemas that use $ref/$defs or aren't type:object. MCP tool names and
// schemas routinely violate both, so we sanitize before sending them.

export function cleanSchemaProperties(props: any): any {
  if (!props || typeof props !== 'object' || Array.isArray(props)) return {};
  const out: any = {};
  for (const [k, v] of Object.entries(props)) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const { $schema, $defs, definitions, $ref, $comment, ...rest }: any = v;
    if (rest.properties && typeof rest.properties === 'object') rest.properties = cleanSchemaProperties(rest.properties);
    if (rest.items && typeof rest.items === 'object' && !Array.isArray(rest.items)) {
      const { $schema: s2, $defs: d2, definitions: df2, $ref: r2, $comment: c2, ...it }: any = rest.items;
      if (it.properties && typeof it.properties === 'object') it.properties = cleanSchemaProperties(it.properties);
      rest.items = it;
    }
    out[k] = rest;
  }
  return out;
}

export function cleanToolSchema(schema: any): any {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return undefined;
  const { $schema, $defs, definitions, $ref, $comment, ...rest }: any = schema;
  if (rest.type && rest.type !== 'object') return undefined;
  if (rest.properties && typeof rest.properties === 'object') rest.properties = cleanSchemaProperties(rest.properties);
  return { type: 'object', ...rest };
}

export function sanitizeToolBase(raw: string): string {
  return String(raw || 'tool').replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+/, '').slice(0, 55) || 'tool';
}

// ─── Credentials ───

export async function getCredentials(base44: any, connectionId: string): Promise<any> {
  const page = await base44.asServiceRole.entities.ConnectorCredentials.filter(
    { connection_id: connectionId },
    { limit: 1 }
  );
  return page.items?.[0] || null;
}

export async function refreshTokenIfNeeded(base44: any, cred: any): Promise<any> {
  if (!cred.token_expires_at || !cred.refresh_token) return cred;
  const expires = new Date(cred.token_expires_at);
  if (expires.getTime() - Date.now() > 5 * 60 * 1000) return cred;
  try {
    const refreshed = await refreshAccessToken(cred.auth_metadata, cred.refresh_token, cred.client_id, cred.client_secret);
    const newExpires = refreshed.expires_in ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString() : null;
    await base44.asServiceRole.entities.ConnectorCredentials.update(cred.id, {
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token || cred.refresh_token,
      token_expires_at: newExpires,
    });
    return { ...cred, access_token: refreshed.access_token };
  } catch { return cred; }
}

// ─── Build DeepSeek tool definitions from the user's active connections ───
// activeIds null = every connected connector; otherwise only the listed ids.

export async function buildConnectorContext(base44: any, userId: string, activeIds: string[] | null) {
  const connPage = await base44.asServiceRole.entities.ConnectorConnection.filter(
    { user_id: userId, status: 'connected' },
    { limit: 50 }
  );
  let connections = connPage.items || [];
  if (activeIds) connections = connections.filter((c: any) => activeIds.includes(c.id));

  const toolMap: any = {};
  const dsTools: any[] = [];
  const usedNames = new Set<string>();
  const MAX_TOOLS = 64;
  const contextLines: string[] = [];

  outer:
  for (let i = 0; i < connections.length; i++) {
    const conn = connections[i];
    let connTools = conn.tools || [];
    // Auto-discover tools if the connection has none stored
    if (connTools.length === 0) {
      try {
        const cred = await getCredentials(base44, conn.id);
        if (cred) {
          const authHeader = cred.auth_header || `Bearer ${cred.access_token}`;
          const mcUrl = conn.provider_url;
          const mcHeaders: Record<string, string> = {
            'Content-Type': 'application/json',
            'Accept': 'application/json, text/event-stream',
            'Authorization': authHeader,
          };
          // Initialize
          const initRes = await fetch(mcUrl, {
            method: 'POST', headers: mcHeaders,
            body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'echo-ai', version: '1.0.0' } } }),
            signal: AbortSignal.timeout(15000),
          });
          if (!initRes.ok) throw new Error(`initialize ${initRes.status}`);
          await initRes.text().catch(() => {});
          // notifications/initialized
          await fetch(mcUrl, {
            method: 'POST', headers: mcHeaders,
            body: JSON.stringify({ jsonrpc: '2.0', method: 'notifications/initialized' }),
            signal: AbortSignal.timeout(10000),
          }).then((r) => r.text().catch(() => {})).catch(() => {});
          // tools/list
          const listRes = await fetch(mcUrl, {
            method: 'POST', headers: mcHeaders,
            body: JSON.stringify({ jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} }),
            signal: AbortSignal.timeout(30000),
          });
          if (!listRes.ok) throw new Error(`tools/list ${listRes.status}`);
          const listText = await listRes.text();
          let listData: any = null;
          const ct = listRes.headers.get('content-type') || '';
          if (ct.includes('text/event-stream')) {
            for (const line of listText.split('\n')) {
              if (line.startsWith('data:')) {
                try { const msg = JSON.parse(line.slice(5).trim()); if (msg?.result) { listData = msg; break; } } catch {}
              }
            }
          } else {
            try { listData = JSON.parse(listText); } catch {}
          }
          const discovered = listData?.result?.tools || [];
          if (discovered.length > 0) {
            connTools = discovered;
            await base44.asServiceRole.entities.ConnectorConnection.update(conn.id, { tools: discovered, status: 'connected', error_message: '' });
          } else {
            throw new Error('No tools returned');
          }
        }
      } catch (e: any) {
        console.warn(`[deepseekTools] Auto-discovery failed for ${conn.provider_name}:`, e?.message || e);
      }
    }
    const usable = connTools.filter((t: any) => conn.permission_mode !== 'deny_all' && conn.tool_overrides?.[t.name] !== 'deny');
    if (usable.length) contextLines.push(`- ${conn.provider_name}: ${usable.map((t: any) => t.name).join(', ')}`);
    else if (conn.permission_mode !== 'deny_all') contextLines.push(`- ${conn.provider_name} (connected but no tools discovered — tell the user to reconnect this service on the Connectors page)`);
    if (conn.permission_mode === 'deny_all') continue;
    for (const tool of connTools) {
      if (dsTools.length >= MAX_TOOLS) break outer;
      const override = conn.tool_overrides?.[tool.name];
      if (override === 'deny') continue;
      let name = `mcp${i}_${sanitizeToolBase(tool.name)}`;
      let n = 2;
      while (usedNames.has(name)) { name = `mcp${i}_${sanitizeToolBase(tool.name)}_${n++}`; }
      usedNames.add(name);
      toolMap[name] = {
        connection_id: conn.id,
        tool_name: tool.name,
        server_url: conn.provider_url,
        permission_mode: override === 'allow' ? 'approve_all' : conn.permission_mode,
        provider_name: conn.provider_name,
      };
      const params = cleanToolSchema(tool.inputSchema);
      dsTools.push({
        type: 'function',
        function: {
          name,
          description: `[${conn.provider_name}] ${tool.description || tool.name}`.slice(0, 1024),
          ...(params ? { parameters: params } : {}),
        },
      });
    }
  }

  const context = contextLines.length
    ? `The user has connected these services and expects you to USE their tools to complete the request:\n${contextLines.join('\n')}\n- When the request involves any of these services — or when the user mentions one by name (e.g., @Netlify) — call that service's tools to take the real action (create, read, update, list, deploy, etc.). Do not just describe what you would do; actually call the tools.\n- If a tool returns an error, tell the user exactly what failed and never claim the operation succeeded. Never say a connector is inaccessible without first trying to call its tools.\n- If the user mentions a service that is not listed here, tell them to connect it first on the Connectors page.\n- If the intended use or essential details are unclear, ask a short targeted question before acting.`
    : '';

  return { dsTools, toolMap, context };
}

// Back-compat alias for deepseekChat.
export const buildConnectorTools = buildConnectorContext;

// ─── Parse @ConnectorName mentions from the latest user message ───
// Returns connection IDs for connectors whose names match a mention.
// This lets users type @Netlify in their message to auto-activate that connector.
export async function resolveMentionedConnectors(base44: any, userId: string, messages: any[]): Promise<string[]> {
  const lastUserMsg = [...messages].reverse().find((m: any) => m.role === 'user');
  if (!lastUserMsg) return [];
  const text = typeof lastUserMsg.content === 'string' ? lastUserMsg.content : (lastUserMsg.text || '');
  const mentions = (text.match(/@([A-Za-z][\w.-]+)/g) || [])
    .map((m: string) => m.slice(1).toLowerCase())
    .filter((n: string) => n.length >= 2);
  if (!mentions.length) return [];
  const connPage = await base44.asServiceRole.entities.ConnectorConnection.filter(
    { user_id: userId, status: 'connected' },
    { limit: 50 }
  );
  return (connPage.items || [])
    .filter((c: any) => {
      const name = c.provider_name.toLowerCase().replace(/[^a-z0-9]/g, '');
      return mentions.some((n: string) => {
        const norm = n.replace(/[^a-z0-9]/g, '');
        return name.includes(norm) || norm.includes(name);
      });
    })
    .map((c: any) => c.id);
}

// ─── DeepSeek call with a tool-execution loop ───
// Auto-executes approve_all tools. Tools in "ask" mode are denied with a message
// (there is no approval UI in the builder). If the tools payload is rejected by
// DeepSeek, retries once without tools. Returns the final message content.
export async function deepSeekWithTools(
  base44: any,
  userId: string,
  messages: any[],
  opts: { active_connectors?: string[] | null; tools?: { dsTools: any[]; toolMap: any }; model?: string; maxTokens?: number; json?: boolean } = {}
): Promise<{ content: string; usage: TokenUsage }> {
  const apiKey = secrets.get('DEEPSEEK_API_KEY');
  if (!apiKey) throw new Error('DeepSeek API key not configured');

  let dsTools: any[], toolMap: any;
  if (opts.tools) {
    ({ dsTools, toolMap } = opts.tools);
  } else {
    ({ dsTools, toolMap } = await buildConnectorContext(base44, userId, opts.active_connectors || null));
  }
  const model = opts.model || 'deepseek-flash';
  const maxTokens = opts.maxTokens || 32768;
  let msgs = [...messages];
  let toolsDisabled = false;
  let total: TokenUsage = { cache_miss_tokens: 0, cache_hit_tokens: 0, completion_tokens: 0 };
  let choice: any = null;
  let depth = 0;

  while (depth < 8) {
    const useTools = dsTools.length > 0 && !toolsDisabled;
    const body: any = {
      model,
      messages: msgs,
      stream: false,
      max_tokens: maxTokens,
      thinking: { type: 'disabled' },
      ...(useTools ? { tools: dsTools } : {}),
      ...((opts.json && !useTools) ? { response_format: { type: 'json_object' } } : {}),
    };

    const res = await fetch(DEEPSEEK_API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(240000),
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      if (useTools && !toolsDisabled) { toolsDisabled = true; continue; }
      throw new Error(`DeepSeek API error (${res.status}): ${errText.slice(0, 300)}`);
    }

    const data = await res.json();
    choice = data.choices?.[0];
    total = addUsage(total, extractUsage(data.usage));

    const toolCalls = choice?.message?.tool_calls;
    if (!toolCalls?.length) break;

    depth++;
    msgs.push(choice.message);

    for (const tc of toolCalls) {
      const info = toolMap[tc.function.name];
      if (!info) {
        msgs.push({ role: 'tool', tool_call_id: tc.id, content: 'Error: Unknown tool.' });
        continue;
      }
      if (info.permission_mode !== 'approve_all') {
        msgs.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: 'Error: This connector tool requires per-action approval, which is not available here. Tell the user to set this connector to "Approve all" on the Connectors page, then retry.',
        });
        continue;
      }
      let cred = await getCredentials(base44, info.connection_id);
      if (!cred) {
        msgs.push({ role: 'tool', tool_call_id: tc.id, content: 'Error: Credentials not found.' });
        continue;
      }
      cred = await refreshTokenIfNeeded(base44, cred);
      const authHeader = cred.auth_header || `Bearer ${cred.access_token}`;
      let args: any = {};
      try { args = JSON.parse(tc.function.arguments || '{}'); } catch {}
      try {
        const result = await mcpCallTool(info.server_url, '', info.tool_name, args, authHeader);
        const resultStr = typeof result === 'string' ? result : JSON.stringify(result);
        msgs.push({ role: 'tool', tool_call_id: tc.id, content: resultStr.slice(0, 8000) });
      } catch (e: any) {
        msgs.push({ role: 'tool', tool_call_id: tc.id, content: `Error: ${e.message}` });
      }
    }
  }

  return { content: choice?.message?.content || '', usage: total };
}

export function parseJsonContent(text: string): any {
  const cleaned = String(text || '').replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    throw new Error('The AI returned an unreadable response. Please try again.');
  }
}