// MCP Client — implements the Model Context Protocol over Streamable HTTP
// with OAuth 2.1 + PKCE + Dynamic Client Registration (DCR).

const MCP_PROTOCOL_VERSION = '2025-06-18';

// ─── PKCE & State helpers ───

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

export function generateCodeVerifier(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return base64url(array);
}

export async function generateCodeChallenge(verifier: string): Promise<string> {
  const encoder = new TextEncoder();
  const data = encoder.encode(verifier);
  const hash = await crypto.subtle.digest('SHA-256', data);
  return base64url(new Uint8Array(hash));
}

export function generateState(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return base64url(array);
}

// ─── SSRF protection ───

export function isUrlSafe(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (!['https:', 'http:'].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    if (['localhost', '127.0.0.1', '0.0.0.0', '::1'].includes(host)) return false;
    if (host.startsWith('192.168.') || host.startsWith('10.') || host.startsWith('172.')) return false;
    if (host === '169.254.169.254' || host === 'metadata.google.internal') return false;
    if (host.endsWith('.local') || host.endsWith('.internal') || host.endsWith('.localhost')) return false;
    return true;
  } catch {
    return false;
  }
}

// ─── MCP response parsing (handles JSON and SSE) ───

async function parseMcpResponse(response: Response): Promise<any> {
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('text/event-stream')) {
    const text = await response.text();
    const lines = text.split('\n');
    for (const line of lines) {
      if (line.startsWith('data: ')) {
        try { return JSON.parse(line.slice(6)); } catch {}
      }
    }
    throw new Error('No JSON-RPC data in SSE response');
  }
  return await response.json();
}

// ─── MCP initialize ───

export async function mcpInitialize(serverUrl: string, token?: string): Promise<any> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/event-stream',
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const response = await fetch(serverUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: { name: 'echo-ai', version: '1.0.0' },
      },
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (response.status === 401) {
    const wwwAuth = response.headers.get('www-authenticate') || '';
    const match = wwwAuth.match(/resource_metadata="([^"]+)"/);
    return { needsAuth: true, metadataUrl: match?.[1] || null };
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`MCP initialize failed: ${response.status} ${text.slice(0, 200)}`);
  }

  const data = await parseMcpResponse(response);
  return { needsAuth: false, data };
}

// ─── OAuth metadata discovery ───

export async function discoverOAuthMetadata(serverUrl: string, metadataUrl?: string): Promise<any> {
  let url = metadataUrl;
  if (!url) {
    const origin = new URL(serverUrl).origin;
    url = `${origin}/.well-known/oauth-authorization-server`;
  }

  const response = await fetch(url, {
    headers: { 'Accept': 'application/json' },
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    throw new Error(`OAuth metadata discovery failed: ${response.status}`);
  }

  return await response.json();
}

// ─── Dynamic Client Registration ───

export async function dynamicClientRegister(registrationEndpoint: string, redirectUri: string): Promise<any> {
  const response = await fetch(registrationEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      client_name: 'Echo AI',
      redirect_uris: [redirectUri],
      grant_types: ['authorization_code', 'refresh_token'],
      token_endpoint_auth_method: 'client_secret_post',
    }),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`DCR failed: ${response.status} ${text.slice(0, 200)}`);
  }

  return await response.json();
}

// ─── Authorization URL builder ───

export function buildAuthUrl(
  metadata: any,
  clientId: string,
  redirectUri: string,
  state: string,
  codeChallenge: string,
  scopes?: string
): string {
  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
    code_challenge: codeChallenge,
    code_challenge_method: 'S256',
  });
  if (scopes) params.set('scope', scopes);
  return `${metadata.authorization_endpoint}?${params}`;
}

// ─── Token exchange ───

export async function exchangeCodeForToken(
  metadata: any,
  code: string,
  redirectUri: string,
  codeVerifier: string,
  clientId: string,
  clientSecret?: string
): Promise<any> {
  const body: Record<string, string> = {
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri,
    code_verifier: codeVerifier,
    client_id: clientId,
  };
  if (clientSecret) body.client_secret = clientSecret;

  const response = await fetch(metadata.token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Token exchange failed: ${response.status} ${text.slice(0, 200)}`);
  }

  return await response.json();
}

// ─── Token refresh ───

export async function refreshAccessToken(
  metadata: any,
  refreshToken: string,
  clientId: string,
  clientSecret?: string
): Promise<any> {
  const body: Record<string, string> = {
    grant_type: 'refresh_token',
    refresh_token: refreshToken,
    client_id: clientId,
  };
  if (clientSecret) body.client_secret = clientSecret;

  const response = await fetch(metadata.token_endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(15000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Token refresh failed: ${response.status} ${text.slice(0, 200)}`);
  }

  return await response.json();
}

// ─── MCP tools/list ───

export async function mcpListTools(serverUrl: string, token: string, authHeader?: string): Promise<any[]> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/event-stream',
  };
  if (authHeader) {
    headers['Authorization'] = authHeader;
  } else if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(serverUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 2,
      method: 'tools/list',
      params: {},
    }),
    signal: AbortSignal.timeout(30000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Tools list failed: ${response.status} ${text.slice(0, 200)}`);
  }

  const data = await parseMcpResponse(response);
  return data?.result?.tools || [];
}

// ─── MCP tools/call ───

export async function mcpCallTool(
  serverUrl: string,
  token: string,
  toolName: string,
  args: any,
  authHeader?: string
): Promise<any> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/event-stream',
  };
  if (authHeader) {
    headers['Authorization'] = authHeader;
  } else if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(serverUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 3,
      method: 'tools/call',
      params: {
        name: toolName,
        arguments: args || {},
      },
    }),
    signal: AbortSignal.timeout(60000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Tool call failed: ${response.status} ${text.slice(0, 200)}`);
  }

  const data = await parseMcpResponse(response);
  if (data?.error) {
    throw new Error(`MCP error: ${data.error.message || JSON.stringify(data.error)}`);
  }
  return data?.result;
}

// ─── MCP ping (connection test) ───

export async function mcpPing(serverUrl: string, token: string, authHeader?: string): Promise<boolean> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'Accept': 'application/json, text/event-stream',
  };
  if (authHeader) {
    headers['Authorization'] = authHeader;
  } else if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(serverUrl, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      jsonrpc: '2.0',
      id: 4,
      method: 'ping',
      params: {},
    }),
    signal: AbortSignal.timeout(15000),
  });

  return response.ok;
}