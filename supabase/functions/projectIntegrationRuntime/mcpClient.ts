// MCP Client — Model Context Protocol over Streamable HTTP with OAuth 2.1:
// protected-resource discovery (RFC 9728), authorization-server metadata (RFC 8414 / OIDC),
// Dynamic Client Registration (RFC 7591), PKCE, resource indicators (RFC 8707) and refresh.
//
// Per-client token settings travel inside the stored auth metadata as `_client`:
//   { token_endpoint_auth_method: 'none' | 'client_secret_post' | 'client_secret_basic', resource: string }

const MCP_PROTOCOL_VERSION = "2025-06-18";
const CLIENT_INFO = { name: "hudby", version: "1.0.0" };

// ─── PKCE & State helpers ───

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(
    /\//g,
    "_",
  ).replace(/=+$/, "");
}

export function generateCodeVerifier(): string {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return base64url(array);
}

export async function generateCodeChallenge(verifier: string): Promise<string> {
  const hash = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return base64url(new Uint8Array(hash));
}

export function generateState(): string {
  return generateCodeVerifier();
}

// ─── SSRF protection ───

export function isUrlSafe(url: string): boolean {
  try {
    const parsed = new URL(url);
    if (!["https:", "http:"].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    // Block all raw IP addresses in any encoding — prevents SSRF to internal/cloud-metadata endpoints.
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) return false; // IPv4
    if (host.includes(":") && /^[0-9a-f:]+$/i.test(host)) return false; // IPv6
    if (host.includes(":") && host.includes(".")) return false; // IPv4-mapped IPv6 (::ffff:127.0.0.1)
    if (/^\d+$/.test(host)) return false; // Decimal IP (e.g. 3232235521)
    if (/^0x[0-9a-f]+/i.test(host)) return false; // Hex IP (e.g. 0x7f.0x0.0x0.0x1)
    // Block known private/loopback/link-local hosts.
    if (["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(host)) {
      return false;
    }
    if (
      host.startsWith("192.168.") || host.startsWith("10.") ||
      host.startsWith("172.")
    ) return false;
    if (host === "169.254.169.254" || host === "metadata.google.internal") {
      return false;
    }
    if (
      host.endsWith(".local") || host.endsWith(".internal") ||
      host.endsWith(".localhost")
    ) return false;
    return true;
  } catch {
    return false;
  }
}

// Validates that an OAuth endpoint URL uses https: (or http: for localhost dev)
// and optionally that its origin matches the expected issuer origin. Prevents
// javascript:, data:, and other dangerous schemes from being used as redirect
// targets, and blocks open-redirect to attacker-controlled domains.
export function validateOAuthEndpoint(
  urlStr: string,
  expectedOrigin?: string,
): void {
  let parsed: URL;
  try {
    parsed = new URL(urlStr);
  } catch {
    throw new Error("Invalid OAuth endpoint URL");
  }
  const isLocalhost = parsed.hostname === "localhost" ||
    parsed.hostname === "127.0.0.1" || parsed.hostname === "0.0.0.0";
  if (
    parsed.protocol !== "https:" &&
    !(isLocalhost && parsed.protocol === "http:")
  ) {
    throw new Error(`OAuth endpoint must use https: ${urlStr}`);
  }
  if (expectedOrigin) {
    let expected: URL;
    try {
      expected = new URL(expectedOrigin);
    } catch {
      throw new Error("Invalid OAuth issuer URL");
    }
    if (parsed.origin !== expected.origin) {
      throw new Error(
        `OAuth endpoint origin mismatch: ${parsed.origin} vs ${expected.origin}`,
      );
    }
  }
}

// ─── SSRF protection: DNS resolution + IP validation ───

// Checks if an IP address is in a private, loopback, link-local, or cloud-metadata range.
function isPrivateIp(ip: string): boolean {
  const clean = ip.replace(/^\[|\]$/g, "");
  // IPv4
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(clean)) {
    const p = clean.split(".").map(Number);
    if (p[0] === 10) return true; // 10.0.0.0/8
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true; // 172.16.0.0/12
    if (p[0] === 192 && p[1] === 168) return true; // 192.168.0.0/16
    if (p[0] === 127) return true; // 127.0.0.0/8 loopback
    if (p[0] === 169 && p[1] === 254) return true; // 169.254.0.0/16 link-local + cloud metadata
    if (p[0] === 0) return true; // 0.0.0.0/8
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true; // 100.64.0.0/10 CGNAT
    return false;
  }
  // IPv6
  const lower = clean.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fe80:")) return true; // link-local
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // ULA fc00::/7
  const v4Mapped = lower.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/); // IPv4-mapped IPv6
  if (v4Mapped) return isPrivateIp(v4Mapped[1]);
  return false;
}

// Resolves a hostname to IP addresses using Deno's DNS resolver, falling back to DNS-over-HTTPS.
async function resolveHostIps(hostname: string): Promise<string[]> {
  // Raw IP — return as-is for direct validation.
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(hostname) || hostname.includes(":")) {
    return [hostname.replace(/^\[|\]$/g, "")];
  }
  let ips: string[] = [];
  try {
    if (typeof Deno !== "undefined" && typeof Deno.resolveDns === "function") {
      const [a, aaaa] = await Promise.all([
        Deno.resolveDns(hostname, "A").catch(() => []),
        Deno.resolveDns(hostname, "AAAA").catch(() => []),
      ]);
      ips = [...(a || []), ...(aaaa || [])];
    }
  } catch {}
  if (!ips.length) {
    try {
      const [aRes, aaaaRes] = await Promise.all([
        fetch(
          `https://dns.google/resolve?name=${
            encodeURIComponent(hostname)
          }&type=A`,
          { signal: AbortSignal.timeout(5000) },
        ).then((r) => r.json()).catch(() => null),
        fetch(
          `https://dns.google/resolve?name=${
            encodeURIComponent(hostname)
          }&type=AAAA`,
          { signal: AbortSignal.timeout(5000) },
        ).then((r) => r.json()).catch(() => null),
      ]);
      ips = [
        ...((aRes?.Answer || []).filter((a: any) => a.type === 1).map((
          a: any,
        ) => a.data)),
        ...((aaaaRes?.Answer || []).filter((a: any) => a.type === 28).map((
          a: any,
        ) => a.data)),
      ];
    } catch {}
  }
  return ips;
}

// Validates that a URL's hostname resolves only to public IP addresses.
async function validateUrlResolved(url: string): Promise<void> {
  const parsed = new URL(url);
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const ips = await resolveHostIps(hostname);
  if (!ips.length) throw new Error(`Could not resolve hostname: ${hostname}`);
  for (const ip of ips) {
    if (isPrivateIp(ip)) {
      throw new Error(`Blocked private/internal IP ${ip} for ${hostname}`);
    }
  }
}

// Safe fetch: validates URL string + resolved IPs, follows redirects manually with re-validation per hop.
// DNS-rebinding guard: after the fetch, re-resolves the hostname and fails closed if it now resolves to
// a private/internal IP. An attacker with a short-TTL record can pass validation on a public IP, then
// flip the record to a private IP before the runtime's fetch re-resolves; this discards the response
// before it reaches the caller so no internal data is exfiltrated.
export async function safeFetch(
  url: string,
  init: RequestInit = {},
  maxHops = 5,
): Promise<Response> {
  let currentUrl = url;
  for (let hop = 0; hop < maxHops; hop++) {
    if (!isUrlSafe(currentUrl)) {
      throw new Error(`Blocked URL: ${new URL(currentUrl).hostname}`);
    }
    await validateUrlResolved(currentUrl);
    const response = await fetch(currentUrl, { ...init, redirect: "manual" });
    // TOCTOU defense: re-resolve and reject if the hostname flipped to a private/internal IP.
    const hostname = new URL(currentUrl).hostname.toLowerCase().replace(
      /^\[|\]$/g,
      "",
    );
    const postIps = await resolveHostIps(hostname);
    if (postIps.some((ip) => isPrivateIp(ip))) {
      response.body?.cancel().catch(() => {});
      throw new Error(`Blocked DNS rebind to private IP for ${hostname}`);
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      response.body?.cancel().catch(() => {});
      if (!location) throw new Error("Redirect without location");
      try {
        currentUrl = new URL(location, currentUrl).href;
      } catch {
        throw new Error("Invalid redirect URL");
      }
      continue;
    }
    return response;
  }
  throw new Error("Too many redirects");
}

// ─── MCP response parsing (JSON or SSE; returns the first JSON-RPC response) ───

async function parseMcpResponse(response: Response): Promise<any> {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream")) return await response.json();
  const reader = response.body!.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (value) buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split("\n");
      buffer = done ? "" : lines.pop() || "";
      for (const line of lines) {
        if (!line.startsWith("data:")) continue;
        try {
          const msg = JSON.parse(line.slice(5).trim());
          if (msg && ("result" in msg || "error" in msg)) return msg;
        } catch {}
      }
      if (done) break;
    }
  } finally {
    reader.cancel().catch(() => {});
  }
  throw new Error("No JSON-RPC response in SSE stream");
}

function baseHeaders(authHeader?: string): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
  };
  if (authHeader) headers["Authorization"] = authHeader;
  return headers;
}

function toAuthHeader(token?: string, authHeader?: string): string | undefined {
  if (authHeader) return authHeader;
  return token ? `Bearer ${token}` : undefined;
}

function parseWwwAuthenticate(value: string) {
  return {
    metadataUrl: (value.match(/resource_metadata="([^"]+)"/) ||
      value.match(/resource_metadata=([^\s,]+)/) || [])[1] || null,
    scope:
      (value.match(/scope="([^"]+)"/) || value.match(/scope=([^\s,]+)/) || [])[
        1
      ] || "",
  };
}

// ─── MCP initialize (also used as the auth probe) ───

export async function mcpInitialize(
  serverUrl: string,
  token?: string,
  timeoutMs = 30000,
): Promise<any> {
  const response = await safeFetch(serverUrl, {
    method: "POST",
    headers: baseHeaders(toAuthHeader(token)),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: CLIENT_INFO,
      },
    }),
    signal: AbortSignal.timeout(timeoutMs),
  });

  const wwwAuth = response.headers.get("www-authenticate") || "";
  if (
    response.status === 401 ||
    (response.status === 403 && /bearer/i.test(wwwAuth))
  ) {
    response.body?.cancel().catch(() => {});
    return { needsAuth: true, ...parseWwwAuthenticate(wwwAuth) };
  }
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      `MCP initialize failed: ${response.status} ${text.slice(0, 200)}`,
    );
  }
  const data = await parseMcpResponse(response);
  if (!data?.result) {
    throw new Error("Server did not return an MCP initialize result");
  }
  return { needsAuth: false, data };
}

// Opens an MCP session (initialize → notifications/initialized) and returns headers for follow-up calls.
async function openSession(
  serverUrl: string,
  authHeader?: string,
): Promise<Record<string, string>> {
  const headers = baseHeaders(authHeader);
  const response = await safeFetch(serverUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 0,
      method: "initialize",
      params: {
        protocolVersion: MCP_PROTOCOL_VERSION,
        capabilities: {},
        clientInfo: CLIENT_INFO,
      },
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      `initialize failed: ${response.status} ${text.slice(0, 200)}`,
    );
  }
  const sessionId = response.headers.get("mcp-session-id");
  const init = await parseMcpResponse(response).catch(() => null);
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;
  if (init?.result?.protocolVersion) {
    headers["MCP-Protocol-Version"] = init.result.protocolVersion;
  }
  await safeFetch(serverUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      method: "notifications/initialized",
    }),
    signal: AbortSignal.timeout(10000),
  }).then((r) => r.body?.cancel()).catch(() => {});
  return headers;
}

async function rpc(
  serverUrl: string,
  headers: Record<string, string>,
  method: string,
  params: any,
  timeoutMs: number,
) {
  const response = await safeFetch(serverUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(
      `${method} failed: ${response.status} ${text.slice(0, 200)}`,
    );
  }
  const data = await parseMcpResponse(response);
  if (data?.error) {
    throw new Error(
      `MCP error: ${data.error.message || JSON.stringify(data.error)}`,
    );
  }
  return data?.result;
}

// ─── OAuth discovery ───

async function fetchJson(url: string, timeoutMs = 8000): Promise<any> {
  try {
    const r = await safeFetch(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

async function findAuthServerMetadata(issuer: string): Promise<any> {
  const u = new URL(issuer);
  const path = u.pathname.replace(/\/$/, "");
  const candidates = path
    ? [
      `${u.origin}/.well-known/oauth-authorization-server${path}`,
      `${u.origin}/.well-known/openid-configuration${path}`,
      `${u.origin}${path}/.well-known/openid-configuration`,
    ]
    : [
      `${u.origin}/.well-known/oauth-authorization-server`,
      `${u.origin}/.well-known/openid-configuration`,
    ];
  for (const url of candidates) {
    const m = await fetchJson(url);
    if (m?.authorization_endpoint && m?.token_endpoint) return m;
  }
  return null;
}

// Resolves the authorization server for an MCP server: protected-resource metadata → AS metadata.
export async function discoverAuthServer(
  serverUrl: string,
  metadataUrl?: string | null,
) {
  const u = new URL(serverUrl);
  const path = u.pathname.replace(/\/$/, "");
  let prm = metadataUrl ? await fetchJson(metadataUrl) : null;
  if (!prm && path) {
    prm = await fetchJson(
      `${u.origin}/.well-known/oauth-protected-resource${path}`,
    );
  }
  if (!prm) {
    prm = await fetchJson(`${u.origin}/.well-known/oauth-protected-resource`);
  }
  const issuer = prm?.authorization_servers?.[0] || u.origin;
  const metadata = await findAuthServerMetadata(issuer);
  if (!metadata) {
    throw new Error(
      `No OAuth authorization server metadata found for ${issuer}`,
    );
  }
  return {
    metadata,
    issuer: metadata.issuer || issuer,
    resource: prm?.resource || "",
    scopes: Array.isArray(prm?.scopes_supported) ? prm.scopes_supported : [],
  };
}

// Classifies a server: 'none' (public), 'oauth' (with discovered auth), 'token' (bearer, no OAuth), 'unavailable'.
export async function probeServer(serverUrl: string): Promise<any> {
  let init;
  try {
    init = await mcpInitialize(serverUrl, undefined, 10000);
  } catch (e: any) {
    return { mode: "unavailable", error: e.message };
  }
  if (!init.needsAuth) return { mode: "none" };
  try {
    const auth = await discoverAuthServer(serverUrl, init.metadataUrl);
    return { mode: "oauth", auth, scope: init.scope };
  } catch (e: any) {
    return { mode: "token", error: e.message };
  }
}

// ─── Dynamic Client Registration ───

export function pickTokenAuthMethod(metadata: any, hasSecret = true): string {
  if (!hasSecret) return "none";
  const methods: string[] = metadata?.token_endpoint_auth_methods_supported ||
    ["client_secret_basic"];
  if (methods.includes("client_secret_post")) return "client_secret_post";
  if (methods.includes("client_secret_basic")) return "client_secret_basic";
  return "none";
}

async function registerOnce(
  endpoint: string,
  redirectUri: string,
  method: string,
  clientUri: string,
) {
  const response = await safeFetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_name: "Hudby",
      ...(clientUri ? { client_uri: clientUri } : {}),
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: method,
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`${response.status} ${text.slice(0, 200)}`);
  }
  const reg = await response.json();
  if (!reg.client_id) throw new Error("registration response had no client_id");
  return {
    ...reg,
    token_endpoint_auth_method: reg.token_endpoint_auth_method || method,
  };
}

export async function dynamicClientRegister(
  endpoint: string,
  redirectUri: string,
  metadata: any = {},
  clientUri = "",
): Promise<any> {
  const method = pickTokenAuthMethod(metadata);
  try {
    return await registerOnce(endpoint, redirectUri, method, clientUri);
  } catch (e) {
    const methods: string[] = metadata?.token_endpoint_auth_methods_supported ||
      [];
    if (method === "none" || (methods.length && !methods.includes("none"))) {
      throw e;
    }
    return await registerOnce(endpoint, redirectUri, "none", clientUri);
  }
}

// ─── Authorization URL builder ───

export function buildAuthUrl(
  metadata: any,
  clientId: string,
  redirectUri: string,
  state: string,
  codeChallenge: string,
  scopes?: string,
): string {
  validateOAuthEndpoint(metadata.authorization_endpoint, metadata.issuer);
  const url = new URL(metadata.authorization_endpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  if (scopes) url.searchParams.set("scope", scopes);
  if (metadata?._client?.resource) {
    url.searchParams.set("resource", metadata._client.resource);
  }
  return url.toString();
}

// Preflight a stored Supabase DCR client before sending the user to the browser.
// Supabase can stop recognizing an older, previously valid client_id and returns
// 422 {"message":"Unrecognized client_id"}. A valid client redirects to login/consent.
// We stop after the first redirect; network failures fail open so sign-in is not blocked.
export async function isOAuthClientRecognized(
  metadata: any,
  clientId: string,
  redirectUri: string,
  scopes = "",
  resource = "",
): Promise<boolean> {
  try {
    validateOAuthEndpoint(metadata.authorization_endpoint, metadata.issuer);
    const verifier = generateCodeVerifier();
    const challenge = await generateCodeChallenge(verifier);
    const url = new URL(metadata.authorization_endpoint);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("client_id", clientId);
    url.searchParams.set("redirect_uri", redirectUri);
    url.searchParams.set("state", generateState());
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");
    if (scopes) url.searchParams.set("scope", scopes);
    if (resource) url.searchParams.set("resource", resource);

    let response: Response;
    try {
      response = await safeFetch(url.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      }, 1);
    } catch (error: any) {
      // A valid authorization request normally redirects to the provider's login/consent page.
      if (/too many redirects/i.test(error?.message || "")) return true;
      // DNS, timeout, or transient provider errors must not prevent the normal OAuth attempt.
      return true;
    }

    const body = await response.text().catch(() => "");
    return !/unrecognized client[_ ]id/i.test(body);
  } catch {
    // The preflight is best-effort. Never block sign-in because the health check failed.
    return true;
  }
}

// ─── Token endpoint (exchange + refresh) ───

async function tokenRequest(
  metadata: any,
  params: Record<string, string>,
  clientId: string,
  clientSecret?: string,
) {
  const method = metadata?._client?.token_endpoint_auth_method ||
    (clientSecret ? "client_secret_post" : "none");
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };
  const body: Record<string, string> = { ...params };
  if (metadata?._client?.resource) body.resource = metadata._client.resource;
  if (method === "client_secret_basic" && clientSecret) {
    headers.Authorization = `Basic ${
      btoa(
        `${encodeURIComponent(clientId)}:${encodeURIComponent(clientSecret)}`,
      )
    }`;
  } else {
    body.client_id = clientId;
    if (clientSecret && method !== "none") body.client_secret = clientSecret;
  }
  validateOAuthEndpoint(metadata.token_endpoint);
  const response = await safeFetch(metadata.token_endpoint, {
    method: "POST",
    headers,
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(15000),
  });
  const text = await response.text();
  let data: any = {};
  try {
    data = JSON.parse(text);
  } catch {
    data = Object.fromEntries(new URLSearchParams(text));
  }
  if (!response.ok || data.error) {
    throw new Error(
      `${data.error || response.status}${
        data.error_description ? `: ${data.error_description}` : ""
      }`,
    );
  }
  return data;
}

export async function exchangeCodeForToken(
  metadata: any,
  code: string,
  redirectUri: string,
  codeVerifier: string,
  clientId: string,
  clientSecret?: string,
): Promise<any> {
  const params: Record<string, string> = {
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
  };
  if (codeVerifier) params.code_verifier = codeVerifier;
  return await tokenRequest(metadata, params, clientId, clientSecret);
}

export async function refreshAccessToken(
  metadata: any,
  refreshToken: string,
  clientId: string,
  clientSecret?: string,
): Promise<any> {
  return await tokenRequest(
    metadata,
    { grant_type: "refresh_token", refresh_token: refreshToken },
    clientId,
    clientSecret,
  );
}

// ─── MCP operations ───

export async function mcpListTools(
  serverUrl: string,
  token: string,
  authHeader?: string,
  maxPages = 5,
): Promise<any[]> {
  const headers = await openSession(serverUrl, toAuthHeader(token, authHeader));
  const tools: any[] = [];
  let cursor: string | undefined;
  for (
    let page = 0;
    page < Math.max(1, Math.min(20, Math.floor(Number(maxPages) || 5)));
    page++
  ) {
    const result = await rpc(
      serverUrl,
      headers,
      "tools/list",
      cursor ? { cursor } : {},
      30000,
    );
    tools.push(...(result?.tools || []));
    cursor = result?.nextCursor;
    if (!cursor) break;
  }
  return tools;
}

export async function mcpCallTool(
  serverUrl: string,
  token: string,
  toolName: string,
  args: any,
  authHeader?: string,
): Promise<any> {
  const headers = await openSession(serverUrl, toAuthHeader(token, authHeader));
  return await rpc(serverUrl, headers, "tools/call", {
    name: toolName,
    arguments: args || {},
  }, 60000);
}

export async function mcpPing(
  serverUrl: string,
  token: string,
  authHeader?: string,
): Promise<boolean> {
  try {
    const headers = await openSession(
      serverUrl,
      toAuthHeader(token, authHeader),
    );
    await rpc(serverUrl, headers, "ping", {}, 15000);
    return true;
  } catch {
    return false;
  }
}
