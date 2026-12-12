// Generated from base44/functions/mcpConnect/entry.ts by scripts/build-provider-functions.mjs. Do not edit by hand.


// hudby-virtual:hudby:supabase-compat
import { createClient as createSupabase } from "npm:@supabase/supabase-js@2";
import { createClient as createShim } from "npm:@staticbot/base44-supabase-shim";
var config = { "schemaPrefix": "public", "entityMap": { "Bot": { "table": "bots", "schema": "public" }, "ApiKey": { "table": "api_keys", "schema": "public" }, "Wallet": { "table": "wallets", "schema": "public" }, "BotChat": { "table": "bot_chats", "schema": "public" }, "BotVote": { "table": "bot_votes", "schema": "public" }, "Message": { "table": "messages", "schema": "public" }, "Payment": { "table": "payments", "schema": "public" }, "Pricing": { "table": "pricings", "schema": "public" }, "AuditLog": { "table": "audit_logs", "schema": "public" }, "CodeTask": { "table": "code_tasks", "schema": "public" }, "OAuthApp": { "table": "oauth_apps", "schema": "public" }, "ApiRequest": { "table": "api_requests", "schema": "public" }, "CodeProject": { "table": "code_projects", "schema": "public" }, "LinkProject": { "table": "link_projects", "schema": "public" }, "Transaction": { "table": "transactions", "schema": "public" }, "UsageRecord": { "table": "usage_records", "schema": "public" }, "Conversation": { "table": "conversations", "schema": "public" }, "OAuthSession": { "table": "oauth_sessions", "schema": "public" }, "TopUpProduct": { "table": "top_up_products", "schema": "public" }, "UserSettings": { "table": "user_settingses", "schema": "public" }, "AffiliateLink": { "table": "affiliate_links", "schema": "public" }, "KnowledgeFile": { "table": "knowledge_files", "schema": "public" }, "ProviderAudit": { "table": "provider_audits", "schema": "public" }, "AffiliateClick": { "table": "affiliate_clicks", "schema": "public" }, "RateLimitState": { "table": "rate_limit_states", "schema": "public" }, "AffiliateConfig": { "table": "affiliate_configs", "schema": "public" }, "AffiliateSignup": { "table": "affiliate_signups", "schema": "public" }, "PlatformSettings": { "table": "platform_settingses", "schema": "public" }, "ConnectorConnection": { "table": "connector_connections", "schema": "public" }, "ConnectorCredentials": { "table": "connector_credentialses", "schema": "public" } }, "integrations": { "defaultBucket": "public_base44_assets", "privateBucket": "public_base44_assets_private" } };
function createClientFromRequest(req) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseAnonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const client = createSupabase(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: req?.headers?.get?.("Authorization") ?? "" } }
  });
  return createShim({
    supabaseUrl,
    supabaseAnonKey,
    supabaseServiceRoleKey: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
    schemaPrefix: config.schemaPrefix,
    entityMap: config.entityMap,
    integrations: config.integrations,
    client
  });
}

// base44/functions/mcpConnect/entry.ts
import { createClient as createAdminClient } from "npm:@supabase/supabase-js@2.118.0";

// base44/shared/mfa.ts
import { createClient } from "npm:@supabase/supabase-js@2.118.0";
function httpError(message, status, code) {
  const error = new Error(message);
  error.status = status;
  if (code) error.code = code;
  return error;
}
var MfaRequiredError = class extends Error {
  status = 403;
  code = "mfa_required";
  constructor() {
    super("Complete your authenticator verification before continuing.");
    this.name = "MfaRequiredError";
  }
};
function isAllowedEmailOtpSession(claims) {
  const email = typeof claims.email === "string" ? claims.email.trim() : "";
  const phone = typeof claims.phone === "string" ? claims.phone.trim() : "";
  if (!email || phone || !Array.isArray(claims.amr)) return false;
  const methods = claims.amr.map((entry) => {
    if (!entry || typeof entry !== "object") return null;
    return entry.method;
  });
  const allowedMethods = /* @__PURE__ */ new Set([
    "otp",
    "email/signup",
    "totp",
    "email_change"
  ]);
  const firstFactors = /* @__PURE__ */ new Set(["otp", "email/signup", "email_change"]);
  return methods.every(
    (method) => typeof method === "string" && allowedMethods.has(method)
  ) && methods.some(
    (method) => typeof method === "string" && firstFactors.has(method)
  );
}
function getAccessToken(req) {
  const authorization = req.headers.get("Authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(authorization);
  if (!match?.[1]) {
    throw httpError("Authentication required.", 401, "unauthorized");
  }
  return match[1];
}
async function getActiveAccountContext(userId, accessToken) {
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceRoleKey) {
    throw httpError(
      "Account security verification is temporarily unavailable.",
      503,
      "account_status_unavailable"
    );
  }
  const userClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  let claimsData;
  let claimsError;
  try {
    const result = await userClient.auth.getClaims(accessToken);
    claimsData = result.data;
    claimsError = result.error;
  } catch {
    throw httpError(
      "Account security verification is temporarily unavailable.",
      503,
      "account_status_unavailable"
    );
  }
  if (claimsError || !claimsData?.claims?.sub || claimsData.claims.sub !== userId) {
    throw httpError(
      "Unable to verify the current account session.",
      401,
      "unauthorized"
    );
  }
  if (!isAllowedEmailOtpSession(claimsData.claims)) {
    throw httpError(
      "Sign in using your email one-time code to continue.",
      403,
      "unsupported_auth_method"
    );
  }
  const adminClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
  let accountData;
  let accountError;
  try {
    const result = await adminClient.auth.admin.getUserById(userId);
    accountData = result.data;
    accountError = result.error;
  } catch {
    throw httpError(
      "Account status verification is temporarily unavailable.",
      503,
      "account_status_unavailable"
    );
  }
  if (accountError) {
    throw httpError(
      "Account status verification is temporarily unavailable.",
      503,
      "account_status_unavailable"
    );
  }
  if (!accountData?.user) {
    throw httpError("The account could not be verified.", 401, "unauthorized");
  }
  if (accountData.user.app_metadata?.deleted === true) {
    throw httpError("This account has been deleted.", 403, "account_deleted");
  }
  if (accountData.user.app_metadata?.role === "banned") {
    throw httpError("This account has been disabled.", 403, "account_banned");
  }
  return { adminClient, claimsData };
}
function accountAccessErrorResponse(error) {
  if (!(error instanceof Error)) return null;
  const candidate = error;
  const code = candidate.code;
  if (code !== "unauthorized" && code !== "unsupported_auth_method" && code !== "account_deleted" && code !== "account_banned" && code !== "account_status_unavailable" && code !== "mfa_required" && code !== "mfa_unavailable") {
    return null;
  }
  const status = candidate.status;
  const responseStatus = status === 401 || status === 403 || status === 503 ? status : 500;
  return Response.json(
    { error: candidate.message, code },
    { status: responseStatus }
  );
}
async function requireMfaForRequest(userId, req) {
  await requireMfaIfEnrolled(userId, getAccessToken(req));
}
async function requireMfaIfEnrolled(userId, accessToken) {
  const { adminClient, claimsData } = await getActiveAccountContext(
    userId,
    accessToken
  );
  let factorData;
  let factorError;
  try {
    const result = await adminClient.auth.admin.mfa.listFactors({ userId });
    factorData = result.data;
    factorError = result.error;
  } catch {
    throw httpError(
      "Account security verification is temporarily unavailable.",
      503,
      "mfa_unavailable"
    );
  }
  if (factorError || !Array.isArray(factorData?.factors)) {
    throw httpError(
      "Account security verification is temporarily unavailable.",
      503,
      "mfa_unavailable"
    );
  }
  const hasVerifiedFactor = factorData.factors.some(
    (factor) => factor.factor_type === "totp" && factor.status === "verified"
  );
  if (hasVerifiedFactor && claimsData.claims.aal !== "aal2") {
    throw new MfaRequiredError();
  }
}

// hudby-virtual:hudby:runtime
var secrets = { get: (name) => Deno.env.get(name) };

// base44/shared/mcpClient.ts
var MCP_PROTOCOL_VERSION = "2025-06-18";
var CLIENT_INFO = { name: "hudby", version: "1.0.0" };
function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
function generateCodeVerifier() {
  const array = new Uint8Array(32);
  crypto.getRandomValues(array);
  return base64url(array);
}
async function generateCodeChallenge(verifier) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  return base64url(new Uint8Array(hash));
}
function generateState() {
  return generateCodeVerifier();
}
function isUrlSafe(url) {
  try {
    const parsed = new URL(url);
    if (!["https:", "http:"].includes(parsed.protocol)) return false;
    const host = parsed.hostname.toLowerCase();
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host)) return false;
    if (host.includes(":") && /^[0-9a-f:]+$/i.test(host)) return false;
    if (host.includes(":") && host.includes(".")) return false;
    if (/^\d+$/.test(host)) return false;
    if (/^0x[0-9a-f]+/i.test(host)) return false;
    if (["localhost", "127.0.0.1", "0.0.0.0", "::1"].includes(host)) return false;
    if (host.startsWith("192.168.") || host.startsWith("10.") || host.startsWith("172.")) return false;
    if (host === "169.254.169.254" || host === "metadata.google.internal") return false;
    if (host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) return false;
    return true;
  } catch {
    return false;
  }
}
function validateOAuthEndpoint(urlStr, expectedOrigin) {
  let parsed;
  try {
    parsed = new URL(urlStr);
  } catch {
    throw new Error("Invalid OAuth endpoint URL");
  }
  const isLocalhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "0.0.0.0";
  if (parsed.protocol !== "https:" && !(isLocalhost && parsed.protocol === "http:")) {
    throw new Error(`OAuth endpoint must use https: ${urlStr}`);
  }
  if (expectedOrigin) {
    let expected;
    try {
      expected = new URL(expectedOrigin);
    } catch {
      throw new Error("Invalid OAuth issuer URL");
    }
    if (parsed.origin !== expected.origin) {
      throw new Error(`OAuth endpoint origin mismatch: ${parsed.origin} vs ${expected.origin}`);
    }
  }
}
function isPrivateIp(ip) {
  const clean = ip.replace(/^\[|\]$/g, "");
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(clean)) {
    const p = clean.split(".").map(Number);
    if (p[0] === 10) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 127) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 0) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true;
    return false;
  }
  const lower = clean.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fe80:")) return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true;
  const v4Mapped = lower.match(/::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Mapped) return isPrivateIp(v4Mapped[1]);
  return false;
}
async function resolveHostIps(hostname) {
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(hostname) || hostname.includes(":")) {
    return [hostname.replace(/^\[|\]$/g, "")];
  }
  let ips = [];
  try {
    if (typeof Deno !== "undefined" && typeof Deno.resolveDns === "function") {
      const [a, aaaa] = await Promise.all([
        Deno.resolveDns(hostname, "A").catch(() => []),
        Deno.resolveDns(hostname, "AAAA").catch(() => [])
      ]);
      ips = [...a || [], ...aaaa || []];
    }
  } catch {
  }
  if (!ips.length) {
    try {
      const [aRes, aaaaRes] = await Promise.all([
        fetch(`https://dns.google/resolve?name=${encodeURIComponent(hostname)}&type=A`, { signal: AbortSignal.timeout(5e3) }).then((r) => r.json()).catch(() => null),
        fetch(`https://dns.google/resolve?name=${encodeURIComponent(hostname)}&type=AAAA`, { signal: AbortSignal.timeout(5e3) }).then((r) => r.json()).catch(() => null)
      ]);
      ips = [
        ...(aRes?.Answer || []).filter((a) => a.type === 1).map((a) => a.data),
        ...(aaaaRes?.Answer || []).filter((a) => a.type === 28).map((a) => a.data)
      ];
    } catch {
    }
  }
  return ips;
}
async function validateUrlResolved(url) {
  const parsed = new URL(url);
  const hostname = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  const ips = await resolveHostIps(hostname);
  if (!ips.length) throw new Error(`Could not resolve hostname: ${hostname}`);
  for (const ip of ips) {
    if (isPrivateIp(ip)) throw new Error(`Blocked private/internal IP ${ip} for ${hostname}`);
  }
}
async function safeFetch(url, init = {}, maxHops = 5) {
  let currentUrl = url;
  for (let hop = 0; hop < maxHops; hop++) {
    if (!isUrlSafe(currentUrl)) throw new Error(`Blocked URL: ${new URL(currentUrl).hostname}`);
    await validateUrlResolved(currentUrl);
    const response = await fetch(currentUrl, { ...init, redirect: "manual" });
    const hostname = new URL(currentUrl).hostname.toLowerCase().replace(/^\[|\]$/g, "");
    const postIps = await resolveHostIps(hostname);
    if (postIps.some((ip) => isPrivateIp(ip))) {
      response.body?.cancel().catch(() => {
      });
      throw new Error(`Blocked DNS rebind to private IP for ${hostname}`);
    }
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      response.body?.cancel().catch(() => {
      });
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
async function parseMcpResponse(response) {
  const contentType = response.headers.get("content-type") || "";
  if (!contentType.includes("text/event-stream")) return await response.json();
  const reader = response.body.getReader();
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
        } catch {
        }
      }
      if (done) break;
    }
  } finally {
    reader.cancel().catch(() => {
    });
  }
  throw new Error("No JSON-RPC response in SSE stream");
}
function baseHeaders(authHeader) {
  const headers = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream"
  };
  if (authHeader) headers["Authorization"] = authHeader;
  return headers;
}
function toAuthHeader(token, authHeader) {
  if (authHeader) return authHeader;
  return token ? `Bearer ${token}` : void 0;
}
function parseWwwAuthenticate(value) {
  return {
    metadataUrl: (value.match(/resource_metadata="([^"]+)"/) || value.match(/resource_metadata=([^\s,]+)/) || [])[1] || null,
    scope: (value.match(/scope="([^"]+)"/) || value.match(/scope=([^\s,]+)/) || [])[1] || ""
  };
}
async function mcpInitialize(serverUrl, token, timeoutMs = 3e4) {
  const response = await safeFetch(serverUrl, {
    method: "POST",
    headers: baseHeaders(toAuthHeader(token)),
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "initialize",
      params: { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO }
    }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  const wwwAuth = response.headers.get("www-authenticate") || "";
  if (response.status === 401 || response.status === 403 && /bearer/i.test(wwwAuth)) {
    response.body?.cancel().catch(() => {
    });
    return { needsAuth: true, ...parseWwwAuthenticate(wwwAuth) };
  }
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`MCP initialize failed: ${response.status} ${text.slice(0, 200)}`);
  }
  const data = await parseMcpResponse(response);
  if (!data?.result) throw new Error("Server did not return an MCP initialize result");
  return { needsAuth: false, data };
}
async function openSession(serverUrl, authHeader) {
  const headers = baseHeaders(authHeader);
  const response = await safeFetch(serverUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 0,
      method: "initialize",
      params: { protocolVersion: MCP_PROTOCOL_VERSION, capabilities: {}, clientInfo: CLIENT_INFO }
    }),
    signal: AbortSignal.timeout(2e4)
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`initialize failed: ${response.status} ${text.slice(0, 200)}`);
  }
  const sessionId = response.headers.get("mcp-session-id");
  const init = await parseMcpResponse(response).catch(() => null);
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;
  if (init?.result?.protocolVersion) headers["MCP-Protocol-Version"] = init.result.protocolVersion;
  await safeFetch(serverUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    signal: AbortSignal.timeout(1e4)
  }).then((r) => r.body?.cancel()).catch(() => {
  });
  return headers;
}
async function rpc(serverUrl, headers, method, params, timeoutMs) {
  const response = await safeFetch(serverUrl, {
    method: "POST",
    headers,
    body: JSON.stringify({ jsonrpc: "2.0", id: Date.now(), method, params }),
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`${method} failed: ${response.status} ${text.slice(0, 200)}`);
  }
  const data = await parseMcpResponse(response);
  if (data?.error) throw new Error(`MCP error: ${data.error.message || JSON.stringify(data.error)}`);
  return data?.result;
}
async function fetchJson(url, timeoutMs = 8e3) {
  try {
    const r = await safeFetch(url, { headers: { Accept: "application/json" }, signal: AbortSignal.timeout(timeoutMs) });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}
async function findAuthServerMetadata(issuer) {
  const u = new URL(issuer);
  const path = u.pathname.replace(/\/$/, "");
  const candidates = path ? [
    `${u.origin}/.well-known/oauth-authorization-server${path}`,
    `${u.origin}/.well-known/openid-configuration${path}`,
    `${u.origin}${path}/.well-known/openid-configuration`
  ] : [`${u.origin}/.well-known/oauth-authorization-server`, `${u.origin}/.well-known/openid-configuration`];
  for (const url of candidates) {
    const m = await fetchJson(url);
    if (m?.authorization_endpoint && m?.token_endpoint) return m;
  }
  return null;
}
async function discoverAuthServer(serverUrl, metadataUrl) {
  const u = new URL(serverUrl);
  const path = u.pathname.replace(/\/$/, "");
  let prm = metadataUrl ? await fetchJson(metadataUrl) : null;
  if (!prm && path) prm = await fetchJson(`${u.origin}/.well-known/oauth-protected-resource${path}`);
  if (!prm) prm = await fetchJson(`${u.origin}/.well-known/oauth-protected-resource`);
  const issuer = prm?.authorization_servers?.[0] || u.origin;
  const metadata = await findAuthServerMetadata(issuer);
  if (!metadata) throw new Error(`No OAuth authorization server metadata found for ${issuer}`);
  return {
    metadata,
    issuer: metadata.issuer || issuer,
    resource: prm?.resource || "",
    scopes: Array.isArray(prm?.scopes_supported) ? prm.scopes_supported : []
  };
}
function pickTokenAuthMethod(metadata, hasSecret = true) {
  if (!hasSecret) return "none";
  const methods = metadata?.token_endpoint_auth_methods_supported || ["client_secret_basic"];
  if (methods.includes("client_secret_post")) return "client_secret_post";
  if (methods.includes("client_secret_basic")) return "client_secret_basic";
  return "none";
}
async function registerOnce(endpoint, redirectUri, method, clientUri) {
  const response = await safeFetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      client_name: "Hudby",
      ...clientUri ? { client_uri: clientUri } : {},
      redirect_uris: [redirectUri],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: method
    }),
    signal: AbortSignal.timeout(15e3)
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`${response.status} ${text.slice(0, 200)}`);
  }
  const reg = await response.json();
  if (!reg.client_id) throw new Error("registration response had no client_id");
  return { ...reg, token_endpoint_auth_method: reg.token_endpoint_auth_method || method };
}
async function dynamicClientRegister(endpoint, redirectUri, metadata = {}, clientUri = "") {
  const method = pickTokenAuthMethod(metadata);
  try {
    return await registerOnce(endpoint, redirectUri, method, clientUri);
  } catch (e) {
    const methods = metadata?.token_endpoint_auth_methods_supported || [];
    if (method === "none" || methods.length && !methods.includes("none")) throw e;
    return await registerOnce(endpoint, redirectUri, "none", clientUri);
  }
}
function buildAuthUrl(metadata, clientId, redirectUri, state, codeChallenge, scopes) {
  validateOAuthEndpoint(metadata.authorization_endpoint, metadata.issuer);
  const url = new URL(metadata.authorization_endpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  url.searchParams.set("code_challenge", codeChallenge);
  url.searchParams.set("code_challenge_method", "S256");
  if (scopes) url.searchParams.set("scope", scopes);
  if (metadata?._client?.resource) url.searchParams.set("resource", metadata._client.resource);
  return url.toString();
}
async function isOAuthClientRecognized(metadata, clientId, redirectUri, scopes = "", resource = "") {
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
    let response;
    try {
      response = await safeFetch(url.toString(), {
        method: "GET",
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(1e4)
      }, 1);
    } catch (error) {
      if (/too many redirects/i.test(error?.message || "")) return true;
      return true;
    }
    const body = await response.text().catch(() => "");
    return !/unrecognized client[_ ]id/i.test(body);
  } catch {
    return true;
  }
}
async function mcpListTools(serverUrl, token, authHeader, maxPages = 5) {
  const headers = await openSession(serverUrl, toAuthHeader(token, authHeader));
  const tools = [];
  let cursor;
  for (let page = 0; page < Math.max(1, Math.min(20, Math.floor(Number(maxPages) || 5))); page++) {
    const result = await rpc(serverUrl, headers, "tools/list", cursor ? { cursor } : {}, 3e4);
    tools.push(...result?.tools || []);
    cursor = result?.nextCursor;
    if (!cursor) break;
  }
  return tools;
}

// base44/shared/connectorCatalog.ts
var APP_URL = "https://project-z6dxc.vercel.app";
var REDIRECT_URI = `${APP_URL}/connectors`;
var CLIENT_METADATA_URL = "https://vtbxidqshrkbeewpqeaq.supabase.co/functions/v1/mcpClientMetadata";
var SIGNIN_REQUIRED = /* @__PURE__ */ new Set([
  "youspot",
  "100hires",
  "scriben",
  "helpdesky",
  "rizzness",
  "kleap"
]);
var VERIFIED_ENDPOINTS = {
  linear: { url: "https://mcp.linear.app/mcp", token_ok: true },
  huggingface: { url: "https://huggingface.co/mcp?login", token_ok: true },
  zapier: { url: "https://mcp.zapier.com/api/mcp/mcp" },
  egnyte: { url: null },
  github: { url: "https://api.githubcopilot.com/mcp/", token_ok: true },
  buildkite: { url: "https://mcp.buildkite.com/mcp", token_ok: true },
  fireflies: { url: "https://api.fireflies.ai/mcp", token_ok: true },
  render: { url: "https://mcp.render.com/mcp", token_ok: true },
  digitalocean: { url: "https://apps.mcp.digitalocean.com/mcp", token_ok: true },
  slack: { url: "https://mcp.slack.com/mcp" },
  hubspot: { url: "https://mcp.hubspot.com/" },
  docusign: { url: "https://mcp.docusign.com/mcp" },
  zendesk: { url: "https://mcp.zendesk.com/mcp" },
  "mongodb-atlas": { url: "https://mcp.mongodb.com/mcp" },
  box: { url: "https://mcp.box.com" },
  discord: { url: "https://mcp.discord.com/mcp" },
  grafana: { url: "https://mcp.grafana.com/mcp" },
  canva: { url: "https://mcp.canva.com/mcp" },
  datadog: { url: "https://mcp.datadoghq.com/api/unstable/mcp-server/mcp" },
  gitlab: { url: "https://gitlab.com/api/v4/mcp" },
  cal: { url: "https://mcp.cal.com/mcp" },
  webflow: { url: "https://mcp.webflow.com/mcp" },
  wix: { url: "https://mcp.wix.com/mcp" },
  klaviyo: { url: "https://mcp.klaviyo.com/mcp" },
  cloudinary: { url: "https://asset-management.mcp.cloudinary.com/mcp" },
  contentful: { url: "https://mcp.contentful.com/mcp" },
  square: { url: "https://mcp.squareup.com/mcp" },
  asana: { url: "https://mcp.asana.com/v2/mcp" },
  paypal: { url: "https://mcp.paypal.com/http" },
  airtable: { url: "https://mcp.airtable.com/mcp" },
  mixpanel: { url: "https://mcp.mixpanel.com/mcp" },
  "customer-io": { url: "https://mcp.customer.io/mcp" },
  beehiiv: { url: "https://mcp.beehiiv.com/mcp" },
  mercury: { url: "https://mcp.mercury.com/mcp" },
  plaid: { url: "https://api.dashboard.plaid.com/mcp/sse" },
  todoist: { url: "https://ai.todoist.net/mcp" },
  wordpress: { url: "https://public-api.wordpress.com/wpcom/v2/mcp/v1" },
  posthog: { url: "https://mcp.posthog.com/mcp" },
  calendly: { url: "https://mcp.calendly.com" },
  resend: { url: "https://mcp.resend.com/mcp" },
  figma: { url: "https://mcp.figma.com/mcp" },
  dropbox: { url: "https://mcp.dropbox.com/mcp" },
  clickup: { url: "https://mcp.clickup.com/mcp" },
  sanity: { url: "https://mcp.sanity.io" },
  jotform: { url: "https://mcp.jotform.com/" },
  polar: { url: "https://mcp.polar.sh/mcp/polar-mcp" },
  railway: { url: "https://mcp.railway.com/mcp" },
  tally: { url: "https://api.tally.so/mcp" },
  coingecko: { url: "https://mcp.api.coingecko.com/mcp" },
  postman: { url: "https://mcp.postman.com/mcp" },
  bitly: { url: "https://api-ssl.bitly.com/v4/mcp" },
  outreach: { url: "https://api.outreach.io/mcp" },
  crossbeam: { url: "https://mcp.crossbeam.com/mcp" },
  datalayer: { url: "https://api.datalayer.sh/mcp" },
  "remote-com": { url: "https://mcp.remote.com/mcp" },
  datahub: { url: "https://mcp.datahub.com/mcp" },
  "1lookup": { url: "https://app.1lookup.io/api/mcp" },
  pulsapi: { url: "https://www.pulsapi.com/api/mcp" },
  revelica: { url: "https://api.revelica.com/mcp" },
  clevra: { url: "https://app.clevra.ai/api/mcp" },
  productboard: { url: "https://mcp.productboard.com" },
  youcan: { url: "https://mcp.youcan.shop" },
  "peak-pim": { url: "https://api.peak-pim.com/mcp" },
  hilead: { url: "https://api.app.hilead.co/mcp" },
  suresend: { url: "https://suresend.ai/mcp" },
  autopersonas: { url: "https://mcp.autopersonas.com" },
  youspot: { url: "https://youspot.com/mcp" },
  midlyr: { url: "https://mcp.midlyr.com/mcp" },
  stremai: { url: "https://stremai.com/api/mcp" },
  canonical: { url: "https://trycanonical.ai/mcp/" },
  kamai: { url: "https://mcp.kamai.io/mcp" },
  aws: { url: "https://aws-mcp.us-east-1.api.aws/mcp" }
};
function faviconUrl(domain) {
  return `https://www.google.com/s2/favicons?domain=${domain}&sz=64`;
}
var BASE_CATALOG = [
  // ═══════════════════════════════════════════════════════════
  // Remote MCP servers — OAuth (try DCR, fallback to pre-registered app)
  // ═══════════════════════════════════════════════════════════
  { id: "sentry", name: "Sentry", description: "Search issues, traces, and releases. Debug errors directly from chat.", category: "Monitoring", domain: "sentry.dev", mcp_url: "https://mcp.sentry.dev/mcp", auth_type: "oauth", docs_url: "https://mcp.sentry.dev/" },
  { id: "linear", name: "Linear", description: "Create, search, and update issues. Manage projects and cycles.", category: "Project Management", domain: "linear.app", mcp_url: "https://mcp.linear.app/mcp", auth_type: "oauth", docs_url: "https://linear.app/docs/mcp" },
  { id: "notion", name: "Notion", description: "Search, read, and create pages in your Notion workspace.", category: "Productivity", domain: "notion.com", mcp_url: "https://mcp.notion.com/mcp", auth_type: "oauth", docs_url: "https://developers.notion.com/guides/mcp/get-started-with-mcp" },
  { id: "supabase", name: "Supabase", description: "Manage projects, databases, branches, and run SQL queries.", category: "Databases", domain: "supabase.com", mcp_url: "https://mcp.supabase.com/mcp?features=docs%2Caccount%2Cdatabase%2Cdebugging%2Cdevelopment%2Cfunctions%2Cbranching%2Cfeedback", auth_type: "oauth", docs_url: "https://supabase.com/docs/guides/ai-tools/mcp" },
  { id: "neon", name: "Neon", description: "Manage Neon Postgres projects, branches, and run SQL queries.", category: "Databases", domain: "neon.tech", mcp_url: "https://mcp.neon.tech/mcp", auth_type: "oauth", docs_url: "https://neon.com/docs/ai/neon-mcp-server" },
  { id: "cloudflare", name: "Cloudflare", description: "Manage DNS, workers, zones, and Cloudflare account resources.", category: "Cloud Infrastructure", domain: "cloudflare.com", mcp_url: "https://mcp.cloudflare.com/mcp", auth_type: "oauth", docs_url: "https://developers.cloudflare.com/agents/model-context-protocol/cloudflare/servers-for-cloudflare/" },
  { id: "vercel", name: "Vercel", description: "Manage deployments, projects, and environments on Vercel.", category: "Developer Tools", domain: "vercel.com", mcp_url: "https://mcp.vercel.com", auth_type: "oauth", docs_url: "https://vercel.com/docs/agent-resources/vercel-mcp" },
  { id: "stripe", name: "Stripe", description: "Create customers, charges, and manage payment flows.", category: "Payments", domain: "stripe.com", mcp_url: "https://mcp.stripe.com", auth_type: "oauth", docs_url: "https://docs.stripe.com/mcp" },
  { id: "huggingface", name: "Hugging Face", description: "Search models, datasets, and spaces on the Hugging Face Hub.", category: "AI/ML", domain: "huggingface.co", mcp_url: "https://huggingface.co/mcp", auth_type: "oauth", docs_url: "https://huggingface.co/docs/hub/en/mcp" },
  { id: "atlassian", name: "Atlassian (Jira & Confluence)", description: "Search Jira issues and Confluence pages across your Atlassian sites.", category: "Project Management", domain: "atlassian.com", mcp_url: "https://mcp.atlassian.com/v2/mcp", auth_type: "oauth", docs_url: "https://developer.atlassian.com/cloud/rovo-mcp/" },
  { id: "zapier", name: "Zapier", description: "Access 9,000+ app actions through Zapier MCP.", category: "Automation", domain: "zapier.com", mcp_url: "https://mcp.zapier.com/mcp", auth_type: "oauth", docs_url: "https://zapier.com/mcp" },
  { id: "miro", name: "Miro", description: "Manage boards and collaborate on Miro.", category: "Productivity", domain: "miro.com", mcp_url: "https://mcp.miro.com/", auth_type: "oauth", docs_url: "https://developers.miro.com/docs/connecting-to-miro-mcp", setup_instructions: "Create an OAuth app in Miro Developer Console. Set the redirect URI to your app URL." },
  { id: "intercom", name: "Intercom", description: "Manage conversations and customer data through Intercom MCP.", category: "CRM", domain: "intercom.com", mcp_url: "https://mcp.intercom.com/mcp", auth_type: "oauth", docs_url: "https://developers.intercom.com/docs/guides/mcp", setup_instructions: "Create an OAuth app in the Intercom Developer Hub. Set the redirect URI to your app URL." },
  { id: "egnyte", name: "Egnyte", description: "Access and manage files through Egnyte Remote MCP Server.", category: "Productivity", domain: "egnyte.com", mcp_url: "https://mcp.egnyte.com/mcp", auth_type: "oauth", docs_url: "https://developers.egnyte.com/docs/Remote_MCP_Server", setup_instructions: "Create an OAuth app in Egnyte Developer Portal. Set the redirect URI to your app URL." },
  { id: "monday", name: "Monday.com", description: "Manage boards, items, and workflows on Monday.com.", category: "Project Management", domain: "monday.com", mcp_url: "https://mcp.monday.com/mcp", auth_type: "oauth", docs_url: "https://developer.monday.com/", setup_instructions: "Create an OAuth app in Monday.com Developer Center. Set the redirect URI to your app URL." },
  { id: "attio", name: "Attio", description: "Manage records, lists, and CRM data in Attio.", category: "CRM", domain: "attio.com", mcp_url: "https://mcp.attio.com/mcp", auth_type: "oauth", docs_url: "https://attio.com/help/reference/attio-ai/attio-mcp", setup_instructions: "Create an OAuth app in Attio Developer Settings. Set the redirect URI to your app URL." },
  // ═══════════════════════════════════════════════════════════
  // Remote MCP servers — API key / PAT
  // ═══════════════════════════════════════════════════════════
  { id: "github", name: "GitHub", description: "Manage repos, issues, PRs, and code search via GitHub MCP.", category: "Developer Tools", domain: "github.com", mcp_url: "https://api.githubcopilot.com/mcp/", auth_type: "oauth", docs_url: "https://github.com/github/github-mcp-server", setup_instructions: "Create a GitHub Personal Access Token at Settings \u2192 Developer settings \u2192 Personal access tokens \u2192 Fine-grained tokens. Select the repo and org scopes you need." },
  { id: "buildkite", name: "Buildkite", description: "Manage builds, pipelines, and agents via Buildkite MCP.", category: "Developer Tools", domain: "buildkite.com", mcp_url: "https://mcp.buildkite.com/mcp", auth_type: "api_key", docs_url: "https://buildkite.com/docs/apis/mcp-server", setup_instructions: "Create an API token at Buildkite \u2192 Settings \u2192 API Access Tokens." },
  { id: "fireflies", name: "Fireflies.ai", description: "Access meeting transcripts and summaries via Fireflies MCP.", category: "Productivity", domain: "fireflies.ai", mcp_url: "https://mcp.fireflies.ai/mcp", auth_type: "api_key", docs_url: "https://fireflies.ai/blog/fireflies-mcp-server", setup_instructions: "Get your Fireflies API key from Settings \u2192 Integrations \u2192 API." },
  { id: "prisma", name: "Prisma", description: "Manage Prisma Postgres databases and schemas via Prisma MCP.", category: "Databases", domain: "prisma.io", mcp_url: "https://mcp.prisma.io/mcp", auth_type: "api_key", docs_url: "https://www.prisma.io/docs/ai/tools/mcp-server", setup_instructions: "Get your Prisma Postgres API key from the Prisma Data Platform." },
  { id: "amplitude", name: "Amplitude", description: "Query events and user analytics via Amplitude MCP.", category: "Analytics", domain: "amplitude.com", mcp_url: "https://mcp.amplitude.com/mcp", auth_type: "api_key", docs_url: "https://amplitude.com/docs/amplitude-ai/amplitude-mcp", setup_instructions: "Get your Amplitude API key and secret from Settings \u2192 API." },
  // ═══════════════════════════════════════════════════════════
  // Providers without remote MCP servers — connect with custom MCP URL + API key
  // ═══════════════════════════════════════════════════════════
  // ─── Communication ───
  { id: "slack", name: "Slack", description: "Send messages, search channels, and manage Slack workspace data.", category: "Communication", domain: "slack.com", mcp_url: null, auth_type: "api_key", docs_url: "https://api.slack.com/", setup_instructions: "Create a Slack app at api.slack.com/apps. Use the Bot User OAuth Token (xoxb-...) or a user token (xoxp-...). If you have a Slack MCP server URL, enter it below." },
  { id: "discord", name: "Discord", description: "Send messages and manage Discord server data.", category: "Communication", domain: "discord.com", mcp_url: null, auth_type: "api_key", docs_url: "https://discord.com/developers/docs/intro", setup_instructions: "Create a Discord app at discord.com/developers/applications. Use the bot token. If you have a Discord MCP server URL, enter it below." },
  { id: "teams", name: "Microsoft Teams", description: "Send messages and manage Teams channels via Microsoft Graph.", category: "Communication", domain: "microsoft.com", mcp_url: null, auth_type: "api_key", docs_url: "https://learn.microsoft.com/en-us/graph/teams-concept-overview", setup_instructions: "Register an app in Azure AD with Microsoft Graph permissions. If you have a Teams MCP server URL, enter it below." },
  { id: "outlook", name: "Microsoft Outlook", description: "Read and send emails via Microsoft Graph.", category: "Communication", domain: "microsoft.com", mcp_url: null, auth_type: "api_key", docs_url: "https://learn.microsoft.com/en-us/graph/api/resources/mail-api-overview", setup_instructions: "Register an app in Azure AD with Mail permissions. If you have an Outlook MCP server URL, enter it below." },
  { id: "discourse", name: "Discourse", description: "Manage forum posts and topics on Discourse.", category: "Communication", domain: "discourse.org", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.discourse.org/", setup_instructions: "Get your Discourse API key from Admin \u2192 API. If you have a Discourse MCP server URL, enter it below." },
  { id: "matrix", name: "Matrix", description: "Send and manage messages on Matrix protocol.", category: "Communication", domain: "matrix.org", mcp_url: null, auth_type: "api_key", docs_url: "https://spec.matrix.org/latest/client-server-api/", setup_instructions: "Get your Matrix access token from your homeserver settings. If you have a Matrix MCP server URL, enter it below." },
  { id: "mattermost", name: "Mattermost", description: "Send messages and manage channels on Mattermost.", category: "Communication", domain: "mattermost.com", mcp_url: null, auth_type: "api_key", docs_url: "https://api.mattermost.com/", setup_instructions: "Get your Mattermost access token from Account Settings \u2192 Security \u2192 Personal Access Tokens. If you have a Mattermost MCP server URL, enter it below." },
  { id: "zulip", name: "Zulip", description: "Send messages and manage streams on Zulip.", category: "Communication", domain: "zulip.com", mcp_url: null, auth_type: "api_key", docs_url: "https://zulip.com/api/", setup_instructions: "Get your Zulip API key from Settings \u2192 Your account \u2192 API keys. If you have a Zulip MCP server URL, enter it below." },
  { id: "chatwoot", name: "Chatwoot", description: "Manage conversations and customer support via Chatwoot.", category: "Communication", domain: "chatwoot.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.chatwoot.com/", setup_instructions: "Get your Chatwoot API key from Profile \u2192 Access Token. If you have a Chatwoot MCP server URL, enter it below." },
  { id: "crisp", name: "Crisp", description: "Manage chat conversations via Crisp.", category: "Communication", domain: "crisp.chat", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.crisp.chat/", setup_instructions: "Get your Crisp API token from Settings \u2192 Website \u2192 Settings \u2192 API. If you have a Crisp MCP server URL, enter it below." },
  { id: "help-scout", name: "Help Scout", description: "Manage tickets and customer support via Help Scout.", category: "Communication", domain: "helpscout.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.helpscout.com/", setup_instructions: "Get your Help Scout API key from Profile \u2192 API Keys. If you have a Help Scout MCP server URL, enter it below." },
  // ─── Productivity ───
  { id: "google-drive", name: "Google Drive", description: "Search, read, and manage files in Google Drive.", category: "Productivity", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/drive/api", setup_instructions: "Create a Google Cloud project and OAuth2 credentials. If you have a Google Drive MCP server URL, enter it below." },
  { id: "google-calendar", name: "Google Calendar", description: "View, create, and manage calendar events.", category: "Productivity", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/calendar/api", setup_instructions: "Create a Google Cloud project and OAuth2 credentials. If you have a Google Calendar MCP server URL, enter it below." },
  { id: "google-sheets", name: "Google Sheets", description: "Read and update spreadsheet data.", category: "Productivity", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/sheets/api", setup_instructions: "Create a Google Cloud project and OAuth2 credentials. If you have a Google Sheets MCP server URL, enter it below." },
  { id: "google-docs", name: "Google Docs", description: "Read and manage Google Docs documents.", category: "Productivity", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/docs/api", setup_instructions: "Create a Google Cloud project and OAuth2 credentials. If you have a Google Docs MCP server URL, enter it below." },
  { id: "google-slides", name: "Google Slides", description: "Manage Google Slides presentations.", category: "Productivity", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/slides/api", setup_instructions: "Create a Google Cloud project and OAuth2 credentials. If you have a Google Slides MCP server URL, enter it below." },
  { id: "google-tasks", name: "Google Tasks", description: "Manage Google Tasks lists and items.", category: "Productivity", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/tasks", setup_instructions: "Create a Google Cloud project and OAuth2 credentials. If you have a Google Tasks MCP server URL, enter it below." },
  { id: "google-contacts", name: "Google Contacts", description: "Manage Google Contacts.", category: "Productivity", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/people/api", setup_instructions: "Create a Google Cloud project and OAuth2 credentials. If you have a Google Contacts MCP server URL, enter it below." },
  { id: "google-forms", name: "Google Forms", description: "Manage Google Forms and responses.", category: "Productivity", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/forms/api", setup_instructions: "Create a Google Cloud project and OAuth2 credentials. If you have a Google Forms MCP server URL, enter it below." },
  { id: "google-photos", name: "Google Photos", description: "Manage Google Photos library.", category: "Productivity", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/photos/library", setup_instructions: "Create a Google Cloud project and OAuth2 credentials. If you have a Google Photos MCP server URL, enter it below." },
  { id: "google-workspace", name: "Google Workspace", description: "Manage Google Workspace admin and users.", category: "Productivity", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/admin-sdk", setup_instructions: "Create a Google Cloud project with Admin SDK API access. If you have a Google Workspace MCP server URL, enter it below." },
  { id: "onedrive", name: "Microsoft OneDrive", description: "Manage files in OneDrive via Microsoft Graph.", category: "Productivity", domain: "microsoft.com", mcp_url: null, auth_type: "api_key", docs_url: "https://learn.microsoft.com/en-us/graph/api/resources/drive", setup_instructions: "Register an app in Azure AD with Files permissions. If you have a OneDrive MCP server URL, enter it below." },
  { id: "sharepoint", name: "SharePoint", description: "Manage SharePoint sites and lists via Microsoft Graph.", category: "Productivity", domain: "microsoft.com", mcp_url: null, auth_type: "api_key", docs_url: "https://learn.microsoft.com/en-us/graph/api/resources/sharepoint", setup_instructions: "Register an app in Azure AD with SharePoint permissions. If you have a SharePoint MCP server URL, enter it below." },
  { id: "excel", name: "Microsoft Excel", description: "Manage Excel files via Microsoft Graph.", category: "Productivity", domain: "microsoft.com", mcp_url: null, auth_type: "api_key", docs_url: "https://learn.microsoft.com/en-us/graph/api/resources/excel", setup_instructions: "Register an app in Azure AD with Files permissions. If you have an Excel MCP server URL, enter it below." },
  { id: "powerpoint", name: "Microsoft PowerPoint", description: "Manage PowerPoint files via Microsoft Graph.", category: "Productivity", domain: "microsoft.com", mcp_url: null, auth_type: "api_key", docs_url: "https://learn.microsoft.com/en-us/graph/api/resources/powerpoint", setup_instructions: "Register an app in Azure AD with Files permissions. If you have a PowerPoint MCP server URL, enter it below." },
  { id: "word", name: "Microsoft Word", description: "Manage Word files via Microsoft Graph.", category: "Productivity", domain: "microsoft.com", mcp_url: null, auth_type: "api_key", docs_url: "https://learn.microsoft.com/en-us/graph/api/resources/word", setup_instructions: "Register an app in Azure AD with Files permissions. If you have a Word MCP server URL, enter it below." },
  { id: "onenote", name: "Microsoft OneNote", description: "Manage OneNote notebooks via Microsoft Graph.", category: "Productivity", domain: "microsoft.com", mcp_url: null, auth_type: "api_key", docs_url: "https://learn.microsoft.com/en-us/graph/api/resources/onenote", setup_instructions: "Register an app in Azure AD with Notes permissions. If you have a OneNote MCP server URL, enter it below." },
  { id: "asana", name: "Asana", description: "Manage tasks, projects, and workspaces.", category: "Project Management", domain: "asana.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.asana.com/", setup_instructions: "Get your Asana PAT from My Profile Settings \u2192 Apps \u2192 Developer App Console. If you have an Asana MCP server URL, enter it below." },
  { id: "clickup", name: "ClickUp", description: "Manage tasks, lists, and spaces in ClickUp.", category: "Project Management", domain: "clickup.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.clickup.com/", setup_instructions: "Get your ClickUp API token from Settings \u2192 Apps. If you have a ClickUp MCP server URL, enter it below." },
  { id: "trello", name: "Trello", description: "Manage boards, lists, and cards.", category: "Project Management", domain: "trello.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.atlassian.com/cloud/trello/", setup_instructions: "Get your Trello API key and token from trello.com/app-key. If you have a Trello MCP server URL, enter it below." },
  { id: "todoist", name: "Todoist", description: "Manage tasks and projects in Todoist.", category: "Project Management", domain: "todoist.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.todoist.com/", setup_instructions: "Get your Todoist API token from Settings \u2192 Integrations. If you have a Todoist MCP server URL, enter it below." },
  { id: "basecamp", name: "Basecamp", description: "Manage projects, to-dos, and messages on Basecamp.", category: "Project Management", domain: "basecamp.com", mcp_url: null, auth_type: "api_key", docs_url: "https://github.com/basecamp/bc3-api", setup_instructions: "Get your Basecamp access token from the Integrations settings. If you have a Basecamp MCP server URL, enter it below." },
  { id: "wrike", name: "Wrike", description: "Manage tasks, projects, and workflows on Wrike.", category: "Project Management", domain: "wrike.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.wrike.com/", setup_instructions: "Get your Wrike API token from Apps \u2192 API. If you have a Wrike MCP server URL, enter it below." },
  { id: "airtable", name: "Airtable", description: "Create and manage bases, tables, records, interfaces and automations through Airtable MCP.", category: "Databases", domain: "airtable.com", mcp_url: "https://mcp.airtable.com/mcp", auth_type: "oauth", docs_url: "https://airtable.com/developers/agents/mcp/getting-started" },
  { id: "coda", name: "Coda", description: "Manage docs, tables, and pages in Coda.", category: "Productivity", domain: "coda.io", mcp_url: null, auth_type: "api_key", docs_url: "https://coda.io/developers/apis/v1", setup_instructions: "Get your Coda API token from Account Settings \u2192 API. If you have a Coda MCP server URL, enter it below." },
  { id: "calendly", name: "Calendly", description: "View and manage scheduling events.", category: "Productivity", domain: "calendly.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.calendly.com/", setup_instructions: "Get your Calendly PAT from Integrations \u2192 API. If you have a Calendly MCP server URL, enter it below." },
  { id: "cal", name: "Cal.com", description: "Manage scheduling and bookings via Cal.com API.", category: "Productivity", domain: "cal.com", mcp_url: null, auth_type: "api_key", docs_url: "https://cal.com/docs/api-reference/v2/introduction", setup_instructions: "Get your Cal.com API key from Settings \u2192 API. If you have a Cal.com MCP server URL, enter it below." },
  { id: "toggl", name: "Toggl Track", description: "Track time entries and manage projects.", category: "Productivity", domain: "toggl.com", mcp_url: null, auth_type: "api_key", docs_url: "https://engineering.toggl.com/docs/", setup_instructions: "Get your Toggl API token from Profile settings. If you have a Toggl MCP server URL, enter it below." },
  { id: "clockify", name: "Clockify", description: "Track time entries and manage workspaces.", category: "Productivity", domain: "clockify.me", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.clockify.me/", setup_instructions: "Get your Clockify API key from Profile \u2192 Preferences. If you have a Clockify MCP server URL, enter it below." },
  { id: "harvest", name: "Harvest", description: "Track time, expenses, and invoices.", category: "Productivity", domain: "harvest.com", mcp_url: null, auth_type: "api_key", docs_url: "https://help.getharvest.com/api-v2/", setup_instructions: "Get your Harvest PAT from Settings \u2192 Integrations. If you have a Harvest MCP server URL, enter it below." },
  { id: "docusign", name: "DocuSign", description: "Manage envelopes and signatures via DocuSign.", category: "Productivity", domain: "docusign.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.docusign.com/", setup_instructions: "Create an app in DocuSign Developer Center. If you have a DocuSign MCP server URL, enter it below." },
  { id: "tally", name: "Tally", description: "Manage Tally forms and submissions.", category: "Productivity", domain: "tally.so", mcp_url: null, auth_type: "api_key", docs_url: "https://tally.so/help", setup_instructions: "Get your Tally API key from Settings \u2192 Integrations. If you have a Tally MCP server URL, enter it below." },
  { id: "typeform", name: "Typeform", description: "Manage Typeform forms and responses.", category: "Productivity", domain: "typeform.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.typeform.com/developers/", setup_instructions: "Get your Typeform API key from Settings \u2192 Developer. If you have a Typeform MCP server URL, enter it below." },
  { id: "jotform", name: "Jotform", description: "Manage Jotform forms and submissions.", category: "Productivity", domain: "jotform.com", mcp_url: null, auth_type: "api_key", docs_url: "https://api.jotform.com/docs/", setup_instructions: "Get your Jotform API key from Settings \u2192 API. If you have a Jotform MCP server URL, enter it below." },
  { id: "formbricks", name: "Formbricks", description: "Manage Formbricks surveys and responses.", category: "Productivity", domain: "formbricks.com", mcp_url: null, auth_type: "api_key", docs_url: "https://formbricks.com/docs", setup_instructions: "Get your Formbricks API key from Settings \u2192 API. If you have a Formbricks MCP server URL, enter it below." },
  { id: "eventbrite", name: "Eventbrite", description: "Manage events and registrations on Eventbrite.", category: "Productivity", domain: "eventbrite.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.eventbrite.com/platform/api/", setup_instructions: "Get your Eventbrite API key from Account Settings \u2192 API. If you have an Eventbrite MCP server URL, enter it below." },
  // ─── Design ───
  { id: "figma", name: "Figma", description: "Read design files and components from Figma.", category: "Design", domain: "figma.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.figma.com/", setup_instructions: "Get your Figma PAT from Account Settings \u2192 Personal access tokens. If you have a Figma MCP server URL, enter it below." },
  { id: "canva", name: "Canva", description: "Manage Canva designs and templates.", category: "Design", domain: "canva.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.canva.dev/", setup_instructions: "Create an app in Canva Developer Portal. If you have a Canva MCP server URL, enter it below." },
  { id: "framer", name: "Framer", description: "Manage Framer sites and content.", category: "Design", domain: "framer.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.framer.com/developers/", setup_instructions: "Get your Framer API token from Site Settings \u2192 API. If you have a Framer MCP server URL, enter it below." },
  // ─── File Storage ───
  { id: "dropbox", name: "Dropbox", description: "Search and manage files in Dropbox.", category: "File Storage", domain: "dropbox.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.dropbox.com/developers", setup_instructions: "Create an app in Dropbox Developer Console. If you have a Dropbox MCP server URL, enter it below." },
  { id: "box", name: "Box", description: "Manage files and folders in Box.", category: "File Storage", domain: "box.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.box.com/", setup_instructions: "Create an app in Box Developer Console. If you have a Box MCP server URL, enter it below." },
  // ─── CRM ───
  { id: "salesforce", name: "Salesforce", description: "Manage CRM records, opportunities, and contacts.", category: "CRM", domain: "salesforce.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.salesforce.com/", setup_instructions: "Get your Salesforce session token or create a Connected App. If you have a Salesforce MCP server URL, enter it below." },
  { id: "hubspot", name: "HubSpot", description: "Manage contacts, deals, and marketing data.", category: "CRM", domain: "hubspot.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.hubspot.com/", setup_instructions: "Get your HubSpot API key or Private App token from Settings \u2192 Integrations. If you have a HubSpot MCP server URL, enter it below." },
  { id: "pipedrive", name: "Pipedrive", description: "Manage deals, contacts, and pipeline stages.", category: "CRM", domain: "pipedrive.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.pipedrive.com/", setup_instructions: "Get your Pipedrive API token from Settings \u2192 Personal preferences \u2192 API. If you have a Pipedrive MCP server URL, enter it below." },
  { id: "freshdesk", name: "Freshdesk", description: "Manage tickets and customer support data.", category: "CRM", domain: "freshdesk.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.freshdesk.com/api/", setup_instructions: "Get your Freshdesk API key from Profile Settings \u2192 API. If you have a Freshdesk MCP server URL, enter it below." },
  { id: "zendesk", name: "Zendesk", description: "Manage tickets and support interactions.", category: "CRM", domain: "zendesk.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.zendesk.com/api-reference/", setup_instructions: "Get your Zendesk API token from Admin \u2192 API. If you have a Zendesk MCP server URL, enter it below." },
  { id: "gorgias", name: "Gorgias", description: "Manage customer support tickets via Gorgias.", category: "CRM", domain: "gorgias.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.gorgias.com/", setup_instructions: "Get your Gorgias API token from Settings \u2192 REST API. If you have a Gorgias MCP server URL, enter it below." },
  { id: "odoo", name: "Odoo", description: "Manage Odoo ERP records and operations.", category: "CRM", domain: "odoo.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.odoo.com/documentation/", setup_instructions: "Get your Odoo API key from Settings \u2192 API Keys. If you have an Odoo MCP server URL, enter it below." },
  { id: "erpnext", name: "ERPNext", description: "Manage ERP records via ERPNext/Frappe API.", category: "CRM", domain: "frappe.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.frappe.io/framework/user/en/api/rest", setup_instructions: "Get your ERPNext API key from User \u2192 API Access. If you have an ERPNext MCP server URL, enter it below." },
  { id: "suitecrm", name: "SuiteCRM", description: "Manage CRM records via SuiteCRM API.", category: "CRM", domain: "suitecrm.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.suitecrm.com/developer/api/", setup_instructions: "Get your SuiteCRM API key from Admin \u2192 API. If you have a SuiteCRM MCP server URL, enter it below." },
  { id: "espocrm", name: "EspoCRM", description: "Manage CRM records via EspoCRM API.", category: "CRM", domain: "espocrm.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.espocrm.com/development/api/", setup_instructions: "Get your EspoCRM API key from User \u2192 API. If you have an EspoCRM MCP server URL, enter it below." },
  // ─── Developer Tools ───
  { id: "gitlab", name: "GitLab", description: "Manage repos, issues, and merge requests.", category: "Developer Tools", domain: "gitlab.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.gitlab.com/api/", setup_instructions: "Get your GitLab PAT from User Settings \u2192 Access Tokens. If you have a GitLab MCP server URL, enter it below." },
  { id: "bitbucket", name: "Bitbucket", description: "Manage repos, PRs, and pipelines on Bitbucket.", category: "Developer Tools", domain: "bitbucket.org", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.atlassian.com/cloud/bitbucket/rest/intro/", setup_instructions: "Get your Bitbucket App Password from Account Settings \u2192 App passwords. If you have a Bitbucket MCP server URL, enter it below." },
  { id: "docker-hub", name: "Docker Hub", description: "Manage Docker repositories and images.", category: "Developer Tools", domain: "docker.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.docker.com/reference/api/hub/latest/", setup_instructions: "Get your Docker Hub PAT from Account Settings \u2192 Security. If you have a Docker Hub MCP server URL, enter it below." },
  { id: "circleci", name: "CircleCI", description: "Manage pipelines and build status.", category: "Developer Tools", domain: "circleci.com", mcp_url: null, auth_type: "api_key", docs_url: "https://circleci.com/docs/api/v2/", setup_instructions: "Get your CircleCI API token from User Settings \u2192 API. If you have a CircleCI MCP server URL, enter it below." },
  { id: "jenkins", name: "Jenkins", description: "Manage Jenkins builds and jobs.", category: "Developer Tools", domain: "jenkins.io", mcp_url: null, auth_type: "api_key", docs_url: "https://www.jenkins.io/doc/book/using/remote-access-api/", setup_instructions: "Get your Jenkins API token from User \u2192 Configure \u2192 API Token. If you have a Jenkins MCP server URL, enter it below." },
  { id: "snyk", name: "Snyk", description: "Manage security scans and vulnerabilities via Snyk.", category: "Developer Tools", domain: "snyk.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.snyk.io/snyk-api", setup_instructions: "Get your Snyk API token from Account Settings \u2192 API. If you have a Snyk MCP server URL, enter it below." },
  { id: "sonarqube", name: "SonarQube", description: "Manage code quality and scans via SonarQube.", category: "Developer Tools", domain: "sonarsource.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.sonarsource.com/sonarqube-server/latest/extension-guide/web-api/", setup_instructions: "Get your SonarQube token from My Account \u2192 Security \u2192 Tokens. If you have a SonarQube MCP server URL, enter it below." },
  { id: "launchdarkly", name: "LaunchDarkly", description: "Manage feature flags and environments.", category: "Developer Tools", domain: "launchdarkly.com", mcp_url: null, auth_type: "api_key", docs_url: "https://apidocs.launchdarkly.com/", setup_instructions: "Get your LaunchDarkly API key from Account Settings \u2192 API. If you have a LaunchDarkly MCP server URL, enter it below." },
  { id: "flagsmith", name: "Flagsmith", description: "Manage feature flags via Flagsmith.", category: "Developer Tools", domain: "flagsmith.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.flagsmith.com/", setup_instructions: "Get your Flagsmith API key from Settings \u2192 API. If you have a Flagsmith MCP server URL, enter it below." },
  { id: "unleash", name: "Unleash", description: "Manage feature flags via Unleash.", category: "Developer Tools", domain: "getunleash.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.getunleash.io/api/", setup_instructions: "Get your Unleash API token from Admin \u2192 API Access. If you have an Unleash MCP server URL, enter it below." },
  { id: "render", name: "Render", description: "Manage services and deployments on Render.", category: "Developer Tools", domain: "render.com", mcp_url: null, auth_type: "api_key", docs_url: "https://api.render.com/docs", setup_instructions: "Get your Render API key from Account Settings \u2192 API Keys. If you have a Render MCP server URL, enter it below." },
  { id: "railway", name: "Railway", description: "Manage services and deployments on Railway.", category: "Developer Tools", domain: "railway.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.railway.com/reference/public-api", setup_instructions: "Get your Railway API token from Settings \u2192 API Tokens. If you have a Railway MCP server URL, enter it below." },
  // ─── Cloud Infrastructure ───
  { id: "aws", name: "AWS", description: "Manage cloud resources across AWS services.", category: "Cloud Infrastructure", domain: "aws.amazon.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.aws.amazon.com/", setup_instructions: "Get your AWS access key ID and secret from IAM \u2192 Users \u2192 Security credentials. If you have an AWS MCP server URL, enter it below." },
  { id: "gcp", name: "Google Cloud", description: "Manage cloud resources on Google Cloud Platform.", category: "Cloud Infrastructure", domain: "cloud.google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://cloud.google.com/apis/docs/overview", setup_instructions: "Get your Google Cloud service account key from IAM \u2192 Service Accounts. If you have a GCP MCP server URL, enter it below." },
  { id: "azure", name: "Azure", description: "Manage cloud resources on Microsoft Azure.", category: "Cloud Infrastructure", domain: "azure.microsoft.com", mcp_url: null, auth_type: "api_key", docs_url: "https://learn.microsoft.com/en-us/rest/api/azure/", setup_instructions: "Get your Azure service principal credentials from Azure AD \u2192 App Registrations. If you have an Azure MCP server URL, enter it below." },
  { id: "digitalocean", name: "DigitalOcean", description: "Manage droplets, spaces, and DNS.", category: "Cloud Infrastructure", domain: "digitalocean.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.digitalocean.com/reference/api/", setup_instructions: "Get your DigitalOcean API token from API \u2192 Tokens. If you have a DigitalOcean MCP server URL, enter it below." },
  { id: "grafana", name: "Grafana", description: "Query dashboards and metrics via Grafana.", category: "Monitoring", domain: "grafana.com", mcp_url: null, auth_type: "api_key", docs_url: "https://grafana.com/docs/grafana/latest/developer-resources/api-reference/", setup_instructions: "Get your Grafana API key from Settings \u2192 API Keys. If you have a Grafana MCP server URL, enter it below." },
  // ─── Monitoring & Analytics ───
  { id: "datadog", name: "Datadog", description: "Query metrics, logs, and monitors.", category: "Monitoring", domain: "datadoghq.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.datadoghq.com/api/latest/", setup_instructions: "Get your Datadog API key and APP key from Integrations \u2192 APIs. If you have a Datadog MCP server URL, enter it below." },
  { id: "posthog", name: "PostHog", description: "Query events, funnels, and user analytics.", category: "Monitoring", domain: "posthog.com", mcp_url: null, auth_type: "api_key", docs_url: "https://posthog.com/docs/api", setup_instructions: "Get your PostHog personal API key from Project Settings \u2192 Personal API Keys. If you have a PostHog MCP server URL, enter it below." },
  { id: "mixpanel", name: "Mixpanel", description: "Query events and funnels in Mixpanel.", category: "Analytics", domain: "mixpanel.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.mixpanel.com/", setup_instructions: "Get your Mixpanel service account credentials from Project Settings \u2192 Service Accounts. If you have a Mixpanel MCP server URL, enter it below." },
  { id: "plausible", name: "Plausible", description: "Query website analytics and stats.", category: "Analytics", domain: "plausible.io", mcp_url: null, auth_type: "api_key", docs_url: "https://plausible.io/docs/stats-api", setup_instructions: "Get your Plausible API key from Settings \u2192 API. If you have a Plausible MCP server URL, enter it below." },
  { id: "umami", name: "Umami", description: "Query website analytics via Umami.", category: "Analytics", domain: "umami.is", mcp_url: null, auth_type: "api_key", docs_url: "https://umami.is/docs", setup_instructions: "Get your Umami API key from Settings \u2192 API. If you have an Umami MCP server URL, enter it below." },
  { id: "google-analytics", name: "Google Analytics", description: "Query analytics data via Google Analytics API.", category: "Analytics", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/analytics", setup_instructions: "Create a Google Cloud project with Analytics API access. If you have a GA MCP server URL, enter it below." },
  { id: "google-search-console", name: "Google Search Console", description: "Query search performance data.", category: "Analytics", domain: "google.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/webmaster-tools", setup_instructions: "Create a Google Cloud project with Search Console API access. If you have a GSC MCP server URL, enter it below." },
  { id: "google-bigquery", name: "Google BigQuery", description: "Run SQL queries on BigQuery datasets.", category: "Databases", domain: "google.com", mcp_url: "https://bigquery.googleapis.com/mcp", auth_type: "oauth", docs_url: "https://cloud.google.com/bigquery/docs/reference/rest" },
  // ─── Email ───
  { id: "resend", name: "Resend", description: "Send and manage transactional emails.", category: "Email", domain: "resend.com", mcp_url: null, auth_type: "api_key", docs_url: "https://resend.com/docs", setup_instructions: "Get your Resend API key from Dashboard \u2192 API Keys. If you have a Resend MCP server URL, enter it below." },
  { id: "sendgrid", name: "SendGrid", description: "Send and manage transactional emails.", category: "Email", domain: "sendgrid.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.twilio.com/docs/sendgrid", setup_instructions: "Get your SendGrid API key from Settings \u2192 API Keys. If you have a SendGrid MCP server URL, enter it below." },
  { id: "mailchimp", name: "Mailchimp", description: "Manage campaigns, lists, and subscribers.", category: "Email", domain: "mailchimp.com", mcp_url: null, auth_type: "api_key", docs_url: "https://mailchimp.com/developer/", setup_instructions: "Get your Mailchimp API key from Profile \u2192 Extras \u2192 API Keys. If you have a Mailchimp MCP server URL, enter it below." },
  { id: "brevo", name: "Brevo", description: "Send emails and manage contacts via Brevo.", category: "Email", domain: "brevo.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.brevo.com/", setup_instructions: "Get your Brevo API key from SMTP & API \u2192 API Keys. If you have a Brevo MCP server URL, enter it below." },
  { id: "customer-io", name: "Customer.io", description: "Manage customer messaging via Customer.io.", category: "Email", domain: "customer.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.customer.io/", setup_instructions: "Get your Customer.io API key from Settings \u2192 API. If you have a Customer.io MCP server URL, enter it below." },
  { id: "onesignal", name: "OneSignal", description: "Send push notifications and manage segments.", category: "Email", domain: "onesignal.com", mcp_url: null, auth_type: "api_key", docs_url: "https://documentation.onesignal.com/", setup_instructions: "Get your OneSignal REST API key from Settings \u2192 Keys & IDs. If you have a OneSignal MCP server URL, enter it below." },
  { id: "klaviyo", name: "Klaviyo", description: "Manage email campaigns and flows via Klaviyo.", category: "Email", domain: "klaviyo.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.klaviyo.com/", setup_instructions: "Get your Klaviyo API key from Settings \u2192 API Keys. If you have a Klaviyo MCP server URL, enter it below." },
  { id: "omnisend", name: "Omnisend", description: "Manage email and SMS campaigns via Omnisend.", category: "Email", domain: "omnisend.com", mcp_url: null, auth_type: "api_key", docs_url: "https://api-docs.omnisend.com/", setup_instructions: "Get your Omnisend API key from Settings \u2192 API. If you have an Omnisend MCP server URL, enter it below." },
  { id: "beehiiv", name: "Beehiiv", description: "Manage newsletter publications via Beehiiv.", category: "Email", domain: "beehiiv.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.beehiiv.com/", setup_instructions: "Get your Beehiiv API key from Settings \u2192 API. If you have a Beehiiv MCP server URL, enter it below." },
  { id: "kit", name: "Kit", description: "Manage email subscribers via Kit (ConvertKit).", category: "Email", domain: "kit.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.kit.com/", setup_instructions: "Get your Kit API key from Settings \u2192 Developer. If you have a Kit MCP server URL, enter it below." },
  { id: "buttondown", name: "Buttondown", description: "Manage newsletter subscribers via Buttondown.", category: "Email", domain: "buttondown.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.buttondown.com/api-introduction", setup_instructions: "Get your Buttondown API key from Settings \u2192 API. If you have a Buttondown MCP server URL, enter it below." },
  { id: "loops", name: "Loops", description: "Manage email contacts via Loops.", category: "Email", domain: "loops.so", mcp_url: null, auth_type: "api_key", docs_url: "https://loops.so/docs/api-reference", setup_instructions: "Get your Loops API key from Settings \u2192 API. If you have a Loops MCP server URL, enter it below." },
  // ─── Social ───
  { id: "spotify", name: "Spotify", description: "Search tracks, manage playlists, and control playback.", category: "Social", domain: "spotify.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.spotify.com/documentation/web-api", setup_instructions: "Create an app in Spotify Developer Dashboard. If you have a Spotify MCP server URL, enter it below." },
  { id: "reddit", name: "Reddit", description: "Search posts, read content, and manage Reddit data.", category: "Social", domain: "reddit.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.reddit.com/dev/api/", setup_instructions: "Create an app at reddit.com/prefs/apps. If you have a Reddit MCP server URL, enter it below." },
  { id: "youtube", name: "YouTube", description: "Search videos, manage playlists via YouTube Data API.", category: "Social", domain: "youtube.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.google.com/youtube/v3", setup_instructions: "Create a Google Cloud project with YouTube Data API access. If you have a YouTube MCP server URL, enter it below." },
  { id: "twitch", name: "Twitch", description: "Manage streams, channels, and chat data.", category: "Social", domain: "twitch.tv", mcp_url: null, auth_type: "api_key", docs_url: "https://dev.twitch.tv/docs/api/", setup_instructions: "Register an app at dev.twitch.tv/console. If you have a Twitch MCP server URL, enter it below." },
  { id: "vimeo", name: "Vimeo", description: "Manage videos and channels on Vimeo.", category: "Social", domain: "vimeo.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.vimeo.com/", setup_instructions: "Get your Vimeo access token from Developer \u2192 Apps. If you have a Vimeo MCP server URL, enter it below." },
  { id: "linkedin", name: "LinkedIn", description: "Manage LinkedIn posts and profile data.", category: "Social", domain: "linkedin.com", mcp_url: null, auth_type: "api_key", docs_url: "https://learn.microsoft.com/en-us/linkedin/", setup_instructions: "Create an app in LinkedIn Developer Network. If you have a LinkedIn MCP server URL, enter it below." },
  { id: "tiktok", name: "TikTok", description: "Manage TikTok content and user data.", category: "Social", domain: "tiktok.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.tiktok.com/", setup_instructions: "Create an app in TikTok Developer Portal. If you have a TikTok MCP server URL, enter it below." },
  { id: "instagram", name: "Instagram", description: "Manage Instagram content and media.", category: "Social", domain: "instagram.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.facebook.com/docs/instagram-api", setup_instructions: "Create an app in Meta Developer Portal. If you have an Instagram MCP server URL, enter it below." },
  { id: "facebook-pages", name: "Facebook Pages", description: "Manage Facebook Pages and posts.", category: "Social", domain: "facebook.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.facebook.com/docs/pages-api", setup_instructions: "Create an app in Meta Developer Portal. If you have a Facebook Pages MCP server URL, enter it below." },
  { id: "mastodon", name: "Mastodon", description: "Post and manage toots on Mastodon instances.", category: "Social", domain: "mastodon.social", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.joinmastodon.org/api/", setup_instructions: "Get your Mastodon access token from Preferences \u2192 Development. If you have a Mastodon MCP server URL, enter it below." },
  { id: "bluesky", name: "Bluesky", description: "Post and manage skeets on Bluesky.", category: "Social", domain: "bsky.app", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.bsky.app/", setup_instructions: "Get your Bluesky app password from Settings \u2192 App Passwords. If you have a Bluesky MCP server URL, enter it below." },
  { id: "meta-ads", name: "Meta Ads", description: "Manage Facebook/Instagram ad campaigns.", category: "Social", domain: "facebook.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.facebook.com/docs/marketing-api", setup_instructions: "Create an app in Meta Developer Portal with Marketing API access. If you have a Meta Ads MCP server URL, enter it below." },
  // ─── E-commerce ───
  { id: "shopify", name: "Shopify", description: "Manage products, orders, and customers.", category: "E-commerce", domain: "shopify.com", mcp_url: "https://setup.shopify.com/mcp", auth_type: "oauth", docs_url: "https://shopify.dev/docs/apps/auth" },
  { id: "woocommerce", name: "WooCommerce", description: "Manage WooCommerce store products and orders.", category: "E-commerce", domain: "woocommerce.com", mcp_url: null, auth_type: "api_key", docs_url: "https://woocommerce.github.io/woocommerce-rest-api-docs/", setup_instructions: "Get your WooCommerce consumer key and secret from WooCommerce \u2192 Settings \u2192 Advanced \u2192 REST API. If you have a WooCommerce MCP server URL, enter it below." },
  { id: "gumroad", name: "Gumroad", description: "Manage Gumroad products and sales.", category: "E-commerce", domain: "gumroad.com", mcp_url: null, auth_type: "api_key", docs_url: "https://app.gumroad.com/api", setup_instructions: "Get your Gumroad access token from Settings \u2192 API. If you have a Gumroad MCP server URL, enter it below." },
  { id: "shippo", name: "Shippo", description: "Manage shipping labels and rates via Shippo.", category: "E-commerce", domain: "goshippo.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.goshippo.com/", setup_instructions: "Get your Shippo API key from Settings \u2192 API. If you have a Shippo MCP server URL, enter it below." },
  // ─── Content ───
  { id: "wordpress", name: "WordPress", description: "Manage posts, pages, and site content.", category: "Content", domain: "wordpress.org", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.wordpress.org/rest-api/", setup_instructions: "Get your WordPress application password from Users \u2192 Profile \u2192 Application Passwords. If you have a WordPress MCP server URL, enter it below." },
  { id: "ghost", name: "Ghost", description: "Manage Ghost blog posts and content.", category: "Content", domain: "ghost.org", mcp_url: null, auth_type: "api_key", docs_url: "https://ghost.org/docs/admin-api/", setup_instructions: "Get your Ghost Admin API key from Settings \u2192 Integrations \u2192 Custom Integration. If you have a Ghost MCP server URL, enter it below." },
  { id: "contentful", name: "Contentful", description: "Manage content entries and assets in Contentful.", category: "Content", domain: "contentful.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.contentful.com/developers/docs/", setup_instructions: "Get your Contentful CMA token from Settings \u2192 API Keys. If you have a Contentful MCP server URL, enter it below." },
  { id: "sanity", name: "Sanity", description: "Manage content in Sanity CMS.", category: "Content", domain: "sanity.io", mcp_url: null, auth_type: "api_key", docs_url: "https://www.sanity.io/docs", setup_instructions: "Get your Sanity API token from Manage \u2192 API. If you have a Sanity MCP server URL, enter it below." },
  { id: "webflow", name: "Webflow", description: "Manage site collections and content in Webflow.", category: "Content", domain: "webflow.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developers.webflow.com/", setup_instructions: "Get your Webflow API token from Project Settings \u2192 API. If you have a Webflow MCP server URL, enter it below." },
  { id: "wix", name: "Wix", description: "Manage Wix site content and data.", category: "Content", domain: "wix.com", mcp_url: "https://mcp.wix.com/mcp", auth_type: "oauth", docs_url: "https://dev.wix.com/" },
  { id: "strapi", name: "Strapi", description: "Manage content via Strapi headless CMS.", category: "Content", domain: "strapi.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.strapi.io/", setup_instructions: "Get your Strapi API token from Settings \u2192 API Tokens. If you have a Strapi MCP server URL, enter it below." },
  { id: "directus", name: "Directus", description: "Manage content via Directus headless CMS.", category: "Content", domain: "directus.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.directus.io/", setup_instructions: "Get your Directus access token from your profile. If you have a Directus MCP server URL, enter it below." },
  // ─── Payments ───
  { id: "paypal", name: "PayPal", description: "Manage PayPal orders, payments, invoices and subscriptions through the official PayPal MCP server.", category: "Payments", domain: "paypal.com", mcp_url: "https://mcp.paypal.com/http", auth_type: "oauth", docs_url: "https://developer.paypal.com/ai-tools/mcp-server" },
  { id: "square", name: "Square", description: "Manage Square payments and orders.", category: "Payments", domain: "square.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.squareup.com/", setup_instructions: "Get your Square access token from Developer \u2192 Credentials. If you have a Square MCP server URL, enter it below." },
  { id: "polar", name: "Polar", description: "Manage Polar subscriptions and payments.", category: "Payments", domain: "polar.sh", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.polar.sh/", setup_instructions: "Get your Polar access token from Settings \u2192 API. If you have a Polar MCP server URL, enter it below." },
  { id: "freshbooks", name: "FreshBooks", description: "Manage invoices and accounting via FreshBooks.", category: "Payments", domain: "freshbooks.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.freshbooks.com/api", setup_instructions: "Get your FreshBooks API token from Settings \u2192 API. If you have a FreshBooks MCP server URL, enter it below." },
  { id: "wave", name: "Wave", description: "Manage Wave accounting and invoices.", category: "Payments", domain: "waveapps.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.waveapps.com/", setup_instructions: "Get your Wave API token from Settings \u2192 API. If you have a Wave MCP server URL, enter it below." },
  { id: "moneybird", name: "Moneybird", description: "Manage Moneybird invoices and accounting.", category: "Payments", domain: "moneybird.com", mcp_url: null, auth_type: "api_key", docs_url: "https://developer.moneybird.com/", setup_instructions: "Get your Moneybird API token from Settings \u2192 API. If you have a Moneybird MCP server URL, enter it below." },
  // ─── Finance ───
  { id: "plaid", name: "Plaid", description: "Connect bank accounts and manage financial data via Plaid.", category: "Finance", domain: "plaid.com", mcp_url: null, auth_type: "api_key", docs_url: "https://plaid.com/docs/", setup_instructions: "Get your Plaid client ID and secret from the Dashboard. If you have a Plaid MCP server URL, enter it below." },
  { id: "mercury", name: "Mercury", description: "Manage Mercury banking data and transactions.", category: "Finance", domain: "mercury.com", mcp_url: "https://mcp.mercury.com/mcp", auth_type: "oauth", docs_url: "https://docs.mercury.com/" },
  { id: "coingecko", name: "CoinGecko", description: "Query crypto prices and market data via CoinGecko.", category: "Finance", domain: "coingecko.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.coingecko.com/", setup_instructions: "Get your CoinGecko API key from the Developer Portal. If you have a CoinGecko MCP server URL, enter it below." },
  { id: "defillama", name: "DefiLlama", description: "Query DeFi TVL and protocol data via DefiLlama.", category: "Finance", domain: "defillama.com", mcp_url: null, auth_type: "api_key", docs_url: "https://defillama.com/docs/api", setup_instructions: "DefiLlama API is public. Enter any placeholder key if needed. If you have a DefiLlama MCP server URL, enter it below." },
  { id: "etherscan", name: "Etherscan", description: "Query Ethereum blockchain data via Etherscan.", category: "Finance", domain: "etherscan.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.etherscan.io/", setup_instructions: "Get your Etherscan API key from Account \u2192 API Keys. If you have an Etherscan MCP server URL, enter it below." },
  // ─── AI/ML ───
  { id: "openai", name: "OpenAI", description: "Generate text, images, and embeddings via OpenAI API.", category: "AI/ML", domain: "openai.com", mcp_url: null, auth_type: "api_key", docs_url: "https://platform.openai.com/docs", setup_instructions: "Get your OpenAI API key from platform.openai.com \u2192 API Keys. If you have an OpenAI MCP server URL, enter it below." },
  { id: "anthropic", name: "Anthropic", description: "Generate text via Claude API.", category: "AI/ML", domain: "anthropic.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.anthropic.com/", setup_instructions: "Get your Anthropic API key from console.anthropic.com \u2192 API Keys. If you have an Anthropic MCP server URL, enter it below." },
  { id: "deepseek", name: "DeepSeek", description: "Generate text via DeepSeek API.", category: "AI/ML", domain: "deepseek.com", mcp_url: null, auth_type: "api_key", docs_url: "https://api-docs.deepseek.com/", setup_instructions: "Get your DeepSeek API key from platform.deepseek.com \u2192 API Keys. If you have a DeepSeek MCP server URL, enter it below." },
  { id: "openrouter", name: "OpenRouter", description: "Access 100+ AI models via OpenRouter.", category: "AI/ML", domain: "openrouter.ai", mcp_url: "https://mcp.openrouter.ai/mcp", auth_type: "oauth", docs_url: "https://openrouter.ai/docs" },
  { id: "groq", name: "Groq", description: "Run fast AI inference via Groq.", category: "AI/ML", domain: "groq.com", mcp_url: null, auth_type: "api_key", docs_url: "https://console.groq.com/docs", setup_instructions: "Get your Groq API key from console.groq.com \u2192 API Keys. If you have a Groq MCP server URL, enter it below." },
  { id: "mistral", name: "Mistral AI", description: "Generate text via Mistral AI API.", category: "AI/ML", domain: "mistral.ai", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.mistral.ai/", setup_instructions: "Get your Mistral API key from console.mistral.ai \u2192 API Keys. If you have a Mistral MCP server URL, enter it below." },
  { id: "cohere", name: "Cohere", description: "Generate text and embeddings via Cohere.", category: "AI/ML", domain: "cohere.com", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.cohere.com/", setup_instructions: "Get your Cohere API key from dashboard.cohere.com \u2192 API Keys. If you have a Cohere MCP server URL, enter it below." },
  { id: "together-ai", name: "Together AI", description: "Run open-source AI models via Together AI.", category: "AI/ML", domain: "together.ai", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.together.ai/", setup_instructions: "Get your Together AI API key from API Keys. If you have a Together AI MCP server URL, enter it below." },
  { id: "fireworks-ai", name: "Fireworks AI", description: "Run AI models via Fireworks AI.", category: "AI/ML", domain: "fireworks.ai", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.fireworks.ai/", setup_instructions: "Get your Fireworks AI API key from API Keys. If you have a Fireworks AI MCP server URL, enter it below." },
  { id: "cloudinary", name: "Cloudinary", description: "Manage images and media via Cloudinary.", category: "AI/ML", domain: "cloudinary.com", mcp_url: null, auth_type: "api_key", docs_url: "https://cloudinary.com/documentation", setup_instructions: "Get your Cloudinary API key from Dashboard. If you have a Cloudinary MCP server URL, enter it below." },
  { id: "pinecone", name: "Pinecone", description: "Search and manage vector embeddings.", category: "AI/ML", domain: "pinecone.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.pinecone.io/", setup_instructions: "Get your Pinecone API key from Dashboard \u2192 API Keys. If you have a Pinecone MCP server URL, enter it below." },
  { id: "qdrant", name: "Qdrant", description: "Search and manage vectors via Qdrant.", category: "AI/ML", domain: "qdrant.tech", mcp_url: null, auth_type: "api_key", docs_url: "https://qdrant.tech/documentation/", setup_instructions: "Get your Qdrant API key from Dashboard. If you have a Qdrant MCP server URL, enter it below." },
  { id: "weaviate", name: "Weaviate", description: "Search and manage vectors via Weaviate.", category: "AI/ML", domain: "weaviate.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.weaviate.io/", setup_instructions: "Get your Weaviate API key from your cluster settings. If you have a Weaviate MCP server URL, enter it below." },
  // ─── Databases ───
  { id: "mongodb-atlas", name: "MongoDB Atlas", description: "Query and manage MongoDB Atlas clusters.", category: "Databases", domain: "mongodb.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.mongodb.com/docs/atlas/api/", setup_instructions: "Get your MongoDB Atlas API key from Access Manager \u2192 API Keys. If you have a MongoDB MCP server URL, enter it below." },
  { id: "planetscale", name: "PlanetScale", description: "Manage databases and run SQL queries on PlanetScale.", category: "Databases", domain: "planetscale.com", mcp_url: null, auth_type: "api_key", docs_url: "https://planetscale.com/docs/api", setup_instructions: "Get your PlanetScale API token from Settings \u2192 API Tokens. If you have a PlanetScale MCP server URL, enter it below." },
  { id: "appwrite", name: "Appwrite", description: "Manage Appwrite databases and auth.", category: "Databases", domain: "appwrite.io", mcp_url: null, auth_type: "api_key", docs_url: "https://appwrite.io/docs", setup_instructions: "Get your Appwrite API key from Overview \u2192 API Keys. If you have an Appwrite MCP server URL, enter it below." },
  { id: "baserow", name: "Baserow", description: "Manage Baserow databases and tables.", category: "Databases", domain: "baserow.io", mcp_url: null, auth_type: "api_key", docs_url: "https://baserow.io/docs/apis", setup_instructions: "Get your Baserow API token from Settings \u2192 API Tokens. If you have a Baserow MCP server URL, enter it below." },
  { id: "nocodb", name: "NocoDB", description: "Manage NocoDB databases and tables.", category: "Databases", domain: "nocodb.com", mcp_url: null, auth_type: "api_key", docs_url: "https://nocodb.com/apis", setup_instructions: "Get your NocoDB API token from Profile \u2192 Tokens. If you have a NocoDB MCP server URL, enter it below." },
  // ─── Automation ───
  { id: "n8n", name: "n8n", description: "Trigger and manage n8n workflows.", category: "Automation", domain: "n8n.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.n8n.io/api/", setup_instructions: "Get your n8n API key from Settings \u2192 API. If you have an n8n MCP server URL, enter it below." },
  { id: "activepieces", name: "Activepieces", description: "Manage Activepieces automation flows.", category: "Automation", domain: "activepieces.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.activepieces.com/docs", setup_instructions: "Get your Activepieces API key from Settings \u2192 API. If you have an Activepieces MCP server URL, enter it below." },
  { id: "pipedream", name: "Pipedream", description: "Manage Pipedream workflows and sources.", category: "Automation", domain: "pipedream.com", mcp_url: null, auth_type: "api_key", docs_url: "https://pipedream.com/docs/", setup_instructions: "Get your Pipedream API key from Settings \u2192 API. If you have a Pipedream MCP server URL, enter it below." },
  { id: "trigger-dev", name: "Trigger.dev", description: "Manage Trigger.dev jobs and tasks.", category: "Automation", domain: "trigger.dev", mcp_url: null, auth_type: "api_key", docs_url: "https://trigger.dev/docs", setup_instructions: "Get your Trigger.dev API key from Project \u2192 API Keys. If you have a Trigger.dev MCP server URL, enter it below." },
  { id: "inngest", name: "Inngest", description: "Manage Inngest functions and events.", category: "Automation", domain: "inngest.com", mcp_url: null, auth_type: "api_key", docs_url: "https://www.inngest.com/docs", setup_instructions: "Get your Inngest API key from Settings \u2192 API. If you have an Inngest MCP server URL, enter it below." },
  { id: "prefect", name: "Prefect", description: "Manage Prefect flows and deployments.", category: "Automation", domain: "prefect.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.prefect.io/", setup_instructions: "Get your Prefect API key from Profile \u2192 API Keys. If you have a Prefect MCP server URL, enter it below." },
  { id: "dagster", name: "Dagster", description: "Manage Dagster pipelines and assets.", category: "Automation", domain: "dagster.io", mcp_url: null, auth_type: "api_key", docs_url: "https://docs.dagster.io/", setup_instructions: "Get your Dagster API token from Settings \u2192 API. If you have a Dagster MCP server URL, enter it below." },
  { id: "airbyte", name: "Airbyte", description: "Manage Airbyte connections and syncs.", category: "Automation", domain: "airbyte.com", mcp_url: null, auth_type: "api_key", docs_url: "https://reference.airbyte.com/", setup_instructions: "Get your Airbyte API key from Workspace \u2192 Settings \u2192 API. If you have an Airbyte MCP server URL, enter it below." },
  // ─── Other ───
  { id: "stack-overflow", name: "Stack Overflow", description: "Search questions and answers on Stack Overflow.", category: "Other", domain: "stackoverflow.com", mcp_url: null, auth_type: "api_key", docs_url: "https://stackoverflow.co/", setup_instructions: "Get your Stack Exchange API key from the API portal. If you have a Stack Overflow MCP server URL, enter it below." },
  // ─── New verified OAuth + DCR providers ───
  { id: "postman", name: "Postman", description: "Test APIs, manage collections, and access Postman workspaces.", category: "Developer Tools", domain: "postman.com", mcp_url: "https://mcp.postman.com/mcp", auth_type: "oauth", docs_url: "https://developers.postman.com/" },
  { id: "bitly", name: "Bitly", description: "Shorten links, manage campaigns, and access click analytics.", category: "Marketing", domain: "bitly.com", mcp_url: "https://api-ssl.bitly.com/v4/mcp", auth_type: "oauth", docs_url: "https://dev.bitly.com/" },
  { id: "outreach", name: "Outreach", description: "Manage prospects, sequences, and sales workflows.", category: "CRM", domain: "outreach.io", mcp_url: "https://api.outreach.io/mcp", auth_type: "oauth", docs_url: "https://developers.outreach.io/mcp-server" },
  { id: "crossbeam", name: "Crossbeam", description: "Analyze partner ecosystems and shared account data.", category: "CRM", domain: "crossbeam.com", mcp_url: "https://mcp.crossbeam.com/mcp", auth_type: "oauth", docs_url: "https://docs.crossbeam.com/" },
  { id: "datalayer", name: "DataLayer", description: "Manage Jupyter notebooks and Dask clusters.", category: "AI/ML", domain: "datalayer.sh", mcp_url: "https://api.datalayer.sh/mcp", auth_type: "oauth", docs_url: "https://docs.datalayer.sh/" },
  { id: "remote-com", name: "Remote", description: "Manage global payroll, benefits, and team operations.", category: "HR", domain: "remote.com", mcp_url: "https://mcp.remote.com/mcp", auth_type: "oauth", docs_url: "https://docs.remote.com/" },
  { id: "datahub", name: "DataHub", description: "Search and manage metadata in your DataHub instance.", category: "Data", domain: "datahub.com", mcp_url: "https://mcp.datahub.com/mcp", auth_type: "oauth", docs_url: "https://docs.datahub.com/" },
  { id: "1lookup", name: "1Lookup", description: "Search and access data through 1Lookup.", category: "Other", domain: "1lookup.io", mcp_url: "https://app.1lookup.io/api/mcp", auth_type: "oauth", docs_url: "https://docs.1lookup.io/" },
  { id: "pulsapi", name: "PulsAPI", description: "Access PulsAPI services and data.", category: "Other", domain: "pulsapi.com", mcp_url: "https://www.pulsapi.com/api/mcp", auth_type: "oauth", docs_url: "https://docs.pulsapi.com/" },
  { id: "revelica", name: "Revelica", description: "Access Revelica services and data.", category: "Other", domain: "revelica.com", mcp_url: "https://api.revelica.com/mcp", auth_type: "oauth", docs_url: "https://docs.revelica.com/" },
  { id: "clevra", name: "Clevra", description: "Access Clevra services and data.", category: "Other", domain: "clevra.ai", mcp_url: "https://app.clevra.ai/api/mcp", auth_type: "oauth", docs_url: "https://docs.clevra.ai/" },
  { id: "productboard", name: "Productboard", description: "Manage features, products, and customer feedback.", category: "Product Management", domain: "productboard.com", mcp_url: "https://mcp.productboard.com", auth_type: "oauth", docs_url: "https://developer.productboard.com/" },
  { id: "youcan", name: "YouCan", description: "Manage e-commerce store products and orders.", category: "E-commerce", domain: "youcan.shop", mcp_url: "https://mcp.youcan.shop", auth_type: "oauth", docs_url: "https://docs.youcan.shop/" },
  { id: "peak-pim", name: "Peak PIM", description: "Manage product information and catalogs.", category: "Productivity", domain: "peak-pim.com", mcp_url: "https://api.peak-pim.com/mcp", auth_type: "oauth", docs_url: "https://developers.peak-pim.com/mcp/authorization" },
  { id: "hilead", name: "Hilead", description: "Manage leads and CRM data in Hilead.", category: "CRM", domain: "hilead.co", mcp_url: "https://api.app.hilead.co/mcp", auth_type: "oauth", docs_url: "https://hilead.co/mcp" },
  { id: "suresend", name: "SureSend CRM", description: "Manage CRM records and communications in SureSend.", category: "CRM", domain: "suresend.ai", mcp_url: "https://suresend.ai/mcp", auth_type: "oauth", docs_url: "https://api.suresend.ai/mcp-help" },
  { id: "autopersonas", name: "AutoPersonas", description: "Generate and manage AI personas.", category: "AI/ML", domain: "autopersonas.com", mcp_url: "https://mcp.autopersonas.com", auth_type: "oauth", docs_url: "https://autopersonas.com/docs/mcp" },
  { id: "youspot", name: "YouSpot", description: "Access YouSpot services and data.", category: "Other", domain: "youspot.com", mcp_url: "https://youspot.com/mcp", auth_type: "oauth", docs_url: "https://connect.com/docs/authentication" },
  { id: "midlyr", name: "MidLyr", description: "Access MidLyr services and data.", category: "Other", domain: "midlyr.com", mcp_url: "https://mcp.midlyr.com/mcp", auth_type: "oauth", docs_url: "https://developer.midlyr.com/mcp/configuration/" },
  { id: "stremai", name: "StremAI", description: "Access StremAI services and data.", category: "AI/ML", domain: "stremai.com", mcp_url: "https://stremai.com/api/mcp", auth_type: "oauth", docs_url: "https://stremai.com/docs/oauth" },
  { id: "canonical", name: "Canonical", description: "Access Canonical AI services and data.", category: "AI/ML", domain: "trycanonical.ai", mcp_url: "https://trycanonical.ai/mcp/", auth_type: "oauth", docs_url: "https://trycanonical.ai/documentation/mcp" },
  { id: "kamai", name: "Kamai", description: "Access Kamai services and data.", category: "AI/ML", domain: "kamai.io", mcp_url: "https://mcp.kamai.io/mcp", auth_type: "oauth", docs_url: "https://kamai.io/developers/mcp" },
  // ─── Custom URL + OAuth (user provides workspace/docs URL, sign-in is automatic) ───
  { id: "twenty", name: "Twenty CRM", description: "Manage contacts, companies, and deals in Twenty CRM.", category: "CRM", domain: "twenty.com", mcp_url: null, auth_type: "oauth", docs_url: "https://github.com/twentyhq/twenty/blob/main/packages/twenty-docs/user-guide/ai/capabilities/mcp.mdx", setup_instructions: "Enter your Twenty CRM workspace MCP URL (e.g., https://your-workspace.twenty.com/mcp). The sign-in will happen automatically via OAuth." },
  { id: "gitbook", name: "GitBook", description: "Search and read published documentation sites.", category: "Content", domain: "gitbook.io", mcp_url: null, auth_type: "oauth", docs_url: "https://github.com/GitBookIO/public-docs/blob/main/documentation/ai-for-your-readers/mcp-servers-for-published-docs.md", setup_instructions: "Enter your GitBook docs site MCP URL (e.g., https://your-docs-site.gitbook.io/~gitbook/mcp). The sign-in will happen automatically via OAuth for authenticated documentation sites." },
  // ─── New verified OAuth + DCR providers (batch 2) ───
  { id: "100hires", name: "100Hires", description: "Manage candidates, job postings, applications, and interview scheduling.", category: "Recruiting", domain: "100hires.com", mcp_url: "https://mcp.100hires.com/mcp", auth_type: "oauth", docs_url: "https://100hires.com/mcp" },
  { id: "nahook", name: "Nahook", description: "Manage webhook endpoints, inspect failed deliveries, and replay requests.", category: "Developer Tools", domain: "nahook.com", mcp_url: "https://mcp.nahook.com/", auth_type: "oauth", docs_url: "https://nahook.com/docs" },
  { id: "contio", name: "Contio", description: "Manage meetings, calendars, action items, and workspace events.", category: "Productivity", domain: "contio.ai", mcp_url: "https://mcp.contio.ai/mcp", auth_type: "oauth", docs_url: "https://contio.ai/docs/mcp" },
  { id: "waypoint", name: "Waypoint", description: "Discover and run agent capabilities through a hosted gateway.", category: "AI/ML", domain: "waypoint.ing", mcp_url: "https://mcp.waypoint.ing/mcp", auth_type: "oauth", docs_url: "https://waypoint.ing/docs" },
  { id: "mailrook", name: "MailRook", description: "Validate emails, process batches, and enrich company information.", category: "Email", domain: "mailrook.com", mcp_url: "https://mcp.mailrook.com/mcp", auth_type: "oauth", docs_url: "https://mailrook.com/docs/mcp" },
  { id: "memuron", name: "Memuron", description: "Search, store, update, and retrieve an organization memory graph.", category: "AI/ML", domain: "memuron.com", mcp_url: "https://api.memuron.com/mcp", auth_type: "oauth", docs_url: "https://memuron.com/docs/mcp" },
  { id: "scriben", name: "Scriben", description: "Retrieve meeting summaries, action items, personal context, and transcripts.", category: "Productivity", domain: "scriben.ai", mcp_url: "https://app.scriben.ai/mcp", auth_type: "oauth", docs_url: "https://scriben.ai/docs/mcp" },
  { id: "gigsmart", name: "GigSmart", description: "Manage gigs, applicants, worker engagements, and timesheets.", category: "HR", domain: "gigsmart.com", mcp_url: "https://requester-mcp.prod.gigsmart.com/mcp", auth_type: "oauth", docs_url: "https://developers.gigsmart.com/" },
  { id: "helpdesky", name: "Helpdesky", description: "Search help articles, manage tickets, update contacts, and administer a helpdesk.", category: "CRM", domain: "helpdesky.io", mcp_url: "https://helpdesky.io/mcp", auth_type: "oauth", docs_url: "https://helpdesky.io/docs/mcp" },
  { id: "deoochform", name: "Deoochform", description: "Create forms, edit fields, publish forms, and read submissions.", category: "Productivity", domain: "deoochform.com", mcp_url: "https://deoochform.com/api/mcp", auth_type: "oauth", docs_url: "https://deoochform.com/docs/mcp" },
  { id: "rizzness", name: "Rizzness", description: "Create form backends, embed forms, and access submissions.", category: "Productivity", domain: "rizzness.com", mcp_url: "https://www.rizzness.com/mcp", auth_type: "oauth", docs_url: "https://rizzness.com/docs/mcp" },
  // ─── URL-embedded auth (user provides unique MCP endpoint URL) ───
  { id: "pabbly-connect", name: "Pabbly Connect", description: "Access 2,000+ app actions through Pabbly Connect MCP.", category: "Automation", domain: "pabbly.com", mcp_url: null, auth_type: "oauth", docs_url: "https://www.pabbly.com/how-to-use-pabbly-connect-mcp-server-step-by-step-guide/", setup_instructions: "In Pabbly Connect, go to Settings and copy your MCP Server URL. Paste it below \u2014 the URL itself authenticates your account." },
  { id: "ottokit", name: "OttoKit", description: "Connect AI to 1,000+ apps through OttoKit MCP.", category: "Automation", domain: "ottokit.com", mcp_url: null, auth_type: "oauth", docs_url: "https://ottokit.com/mcp-server", setup_instructions: "In OttoKit, generate your MCP endpoint URL from the MCP settings page. Paste it below \u2014 the URL itself authenticates your account." },
  // ─── User-provided remote MCP servers (batch 3) ───
  { id: "microsoft-learn", name: "Microsoft Learn", description: "Search Microsoft Learn documentation and technical docs.", category: "Developer Tools", domain: "microsoft.com", mcp_url: "https://learn.microsoft.com/api/mcp", auth_type: "oauth", docs_url: "https://learn.microsoft.com/en-us/mcp/" },
  { id: "deepwiki", name: "DeepWiki", description: "Search and read wiki documentation for open-source repos.", category: "Developer Tools", domain: "deepwiki.com", mcp_url: "https://mcp.deepwiki.com/mcp", auth_type: "oauth", docs_url: "https://deepwiki.com/" },
  { id: "context7", name: "Context7", description: "Fetch up-to-date docs for libraries and frameworks.", category: "Developer Tools", domain: "context7.com", mcp_url: "https://mcp.context7.com/mcp", auth_type: "oauth", docs_url: "https://context7.com/" },
  { id: "firecrawl", name: "Firecrawl", description: "Crawl, scrape, and search the web via Firecrawl.", category: "Developer Tools", domain: "firecrawl.dev", mcp_url: "https://mcp.firecrawl.dev/v2/mcp-oauth", auth_type: "oauth", docs_url: "https://docs.firecrawl.dev/mcp" },
  { id: "browserbase", name: "Browserbase", description: "Run and control cloud browsers via Browserbase.", category: "Developer Tools", domain: "browserbase.com", mcp_url: "https://mcp.browserbase.com/mcp", auth_type: "oauth", docs_url: "https://docs.browserbase.com/mcp" },
  { id: "grep-app", name: "Grep.app", description: "Search public code across GitHub repos via Grep.app.", category: "Developer Tools", domain: "grep.app", mcp_url: "https://mcp.grep.app", auth_type: "oauth", docs_url: "https://grep.app/" },
  { id: "make", name: "Make", description: "Access 2,000+ app actions and scenarios through Make MCP.", category: "Automation", domain: "make.com", mcp_url: "https://mcp.make.com", auth_type: "oauth", docs_url: "https://www.make.com/en/mcp" },
  { id: "yahoo-finance", name: "Yahoo Finance", description: "Query stock prices, quotes, and market data via Yahoo Finance.", category: "Finance", domain: "finance.yahoo.com", mcp_url: "https://gateway.mcpservers.org/yahoo-finance/mcp", auth_type: "oauth", docs_url: "https://finance.yahoo.com/" },
  { id: "adsumo", name: "AdSumo", description: "Access AdSumo services and data.", category: "Other", domain: "adsumo.ai", mcp_url: "https://www.adsumo.ai/api/mcp", auth_type: "oauth", docs_url: "https://www.adsumo.ai/" },
  { id: "granola", name: "Granola", description: "Access meeting notes and summaries via Granola.", category: "Productivity", domain: "granola.ai", mcp_url: "https://mcp.granola.ai/mcp", auth_type: "oauth", docs_url: "https://granola.ai/mcp" },
  { id: "isonavigator", name: "ISONavigator", description: "Navigate ISO 20022 financial messaging standards.", category: "Finance", domain: "isonavigator.io", mcp_url: "https://mcp.isonavigator.io/iso20022", auth_type: "oauth", docs_url: "https://isonavigator.io/" },
  { id: "ahrefs", name: "Ahrefs", description: "Access SEO data, backlinks, and site analytics via Ahrefs.", category: "Marketing", domain: "ahrefs.com", mcp_url: "https://api.ahrefs.com/mcp/mcp", auth_type: "oauth", docs_url: "https://ahrefs.com/mcp" },
  { id: "alltrails", name: "AllTrails", description: "Search trails, routes, and outdoor activity data via AllTrails.", category: "Other", domain: "alltrails.com", mcp_url: "https://www.alltrails.com/mcp", auth_type: "oauth", docs_url: "https://www.alltrails.com/" },
  { id: "aws-marketplace", name: "AWS Marketplace", description: "Browse and manage AWS Marketplace products via AWS MCP.", category: "Cloud Infrastructure", domain: "aws.amazon.com", mcp_url: "https://marketplace-mcp.us-east-1.api.aws/mcp", auth_type: "oauth", docs_url: "https://aws.amazon.com/marketplace/" },
  { id: "coindesk", name: "CoinDesk", description: "Access crypto news, prices, and market data via CoinDesk.", category: "Finance", domain: "coindesk.com", mcp_url: "https://mcp.coindesk.com/mcp", auth_type: "oauth", docs_url: "https://www.coindesk.com/" },
  { id: "crypto-com", name: "Crypto.com", description: "Query crypto market data and prices via Crypto.com.", category: "Finance", domain: "crypto.com", mcp_url: "https://mcp.crypto.com/market-data/mcp", auth_type: "oauth", docs_url: "https://crypto.com/" },
  { id: "elevenlabs", name: "ElevenLabs", description: "Generate speech and manage voices via ElevenLabs.", category: "AI/ML", domain: "elevenlabs.io", mcp_url: "https://api.elevenlabs.io/v1/mcp", auth_type: "oauth", docs_url: "https://elevenlabs.io/docs/mcp" },
  { id: "fellow", name: "Fellow", description: "Manage meeting notes, agendas, and action items via Fellow.", category: "Productivity", domain: "fellow.app", mcp_url: "https://fellow.app/mcp", auth_type: "oauth", docs_url: "https://help.fellow.app/" },
  { id: "guru", name: "Guru", description: "Access company knowledge base and cards via Guru.", category: "Productivity", domain: "getguru.com", mcp_url: "https://mcp.api.getguru.com/mcp", auth_type: "oauth", docs_url: "https://www.getguru.com/mcp" },
  { id: "hostinger", name: "Hostinger", description: "Manage hosting accounts and websites via Hostinger.", category: "Cloud Infrastructure", domain: "hostinger.com", mcp_url: "https://mcp.hostinger.com", auth_type: "oauth", docs_url: "https://www.hostinger.com/" },
  { id: "incident-io", name: "incident.io", description: "Manage incidents, on-call schedules, and alerts via incident.io.", category: "Monitoring", domain: "incident.io", mcp_url: "https://mcp.incident.io/mcp", auth_type: "oauth", docs_url: "https://incident.io/mcp" },
  { id: "katto", name: "Katto", description: "Access Katto services and data.", category: "Other", domain: "katto.tech", mcp_url: "https://mcp.katto.tech/mcp", auth_type: "oauth", docs_url: "https://katto.tech/" },
  { id: "polymarketscan", name: "PolymarketScan", description: "Scan and query Polymarket prediction market data.", category: "Finance", domain: "polymarketscan.org", mcp_url: "https://mcp.polymarketscan.org/mcp", auth_type: "oauth", docs_url: "https://polymarketscan.org/" },
  { id: "twelvedata", name: "Twelvedata", description: "Query stock, forex, and crypto market data via Twelvedata.", category: "Finance", domain: "twelvedata.com", mcp_url: "https://mcp.twelvedata.com/mcp", auth_type: "oauth", docs_url: "https://twelvedata.com/docs" },
  { id: "affiliatespy", name: "AffiliateSpy", description: "Monitor and analyze affiliate programs via AffiliateSpy.", category: "Marketing", domain: "affiliatespy.io", mcp_url: "https://www.affiliatespy.io/api/mcp", auth_type: "oauth", docs_url: "https://www.affiliatespy.io/" },
  { id: "hunter", name: "Hunter", description: "Find and verify email addresses via Hunter.", category: "Marketing", domain: "hunter.io", mcp_url: "https://mcp.hunter.io/mcp", auth_type: "oauth", docs_url: "https://hunter.io/mcp" },
  { id: "indeed", name: "Indeed", description: "Search jobs and manage recruiting data via Indeed.", category: "Recruiting", domain: "indeed.com", mcp_url: "https://mcp.indeed.com/claude/mcp", auth_type: "oauth", docs_url: "https://indeed.com/" },
  { id: "kleap", name: "Kleap", description: "Access Kleap services and data.", category: "Other", domain: "kleap.co", mcp_url: "https://kleap.co/api/mcp", auth_type: "oauth", docs_url: "https://kleap.co/" },
  { id: "meetkuro", name: "MeetKuro", description: "Access MeetKuro services and data.", category: "Other", domain: "meetkuro.com", mcp_url: "https://api.meetkuro.com/mcp", auth_type: "oauth", docs_url: "https://meetkuro.com/" },
  { id: "mailerlite", name: "MailerLite", description: "Manage email campaigns and subscribers via MailerLite.", category: "Email", domain: "mailerlite.com", mcp_url: "https://mcp.mailerlite.com/mcp", auth_type: "oauth", docs_url: "https://www.mailerlite.com/docs/mcp" },
  { id: "memeswap", name: "MemeSwap", description: "Access MemeSwap token and meme coin data.", category: "Finance", domain: "memeswap.fun", mcp_url: "https://mcp.memeswap.fun/mcp", auth_type: "oauth", docs_url: "https://memeswap.fun/" },
  { id: "openrevenue", name: "OpenRevenue", description: "Access OpenRevenue financial data and services.", category: "Finance", domain: "openrevenue.com", mcp_url: "https://mcp.openrevenue.com/mcp", auth_type: "oauth", docs_url: "https://openrevenue.com/" },
  { id: "whop", name: "Whop", description: "Manage Whop products, orders, and payments via Whop MCP.", category: "Payments", domain: "whop.com", mcp_url: "https://mcp.whop.com/mcp", auth_type: "oauth", docs_url: "https://whop.com/docs/mcp" },
  { id: "otter-ai", name: "Otter.ai", description: "Access meeting transcripts and notes via Otter.ai.", category: "Productivity", domain: "otter.ai", mcp_url: "https://mcp.otter.ai/mcp", auth_type: "oauth", docs_url: "https://otter.ai/" },
  { id: "audioscrape", name: "Audioscrape", description: "Search and access audio content via Audioscrape.", category: "Other", domain: "audioscrape.com", mcp_url: "https://mcp.audioscrape.com", auth_type: "oauth", docs_url: "https://audioscrape.com/" },
  { id: "cortex-io", name: "Cortex", description: "Manage account data and revenue intelligence via Cortex.", category: "CRM", domain: "cortex.io", mcp_url: "https://mcp.cortex.io/mcp", auth_type: "oauth", docs_url: "https://docs.cortex.io/mcp" },
  { id: "dodopayments", name: "DodoPayments", description: "Manage products, orders, and payments via DodoPayments.", category: "Payments", domain: "dodopayments.com", mcp_url: "https://mcp.dodopayments.com/sse", auth_type: "oauth", docs_url: "https://dodopayments.com/docs/mcp" },
  { id: "hive-intelligence", name: "Hive Intelligence", description: "Access on-chain crypto and blockchain data via Hive Intelligence.", category: "Finance", domain: "hiveintelligence.xyz", mcp_url: "https://hiveintelligence.xyz/mcp", auth_type: "oauth", docs_url: "https://hiveintelligence.xyz/" },
  { id: "instantdb", name: "InstantDB", description: "Manage InstantDB databases and data via InstantDB MCP.", category: "Databases", domain: "instantdb.com", mcp_url: "https://mcp.instantdb.com/mcp", auth_type: "oauth", docs_url: "https://www.instantdb.com/docs/mcp" },
  { id: "jam", name: "Jam", description: "Report and manage bugs via Jam.", category: "Developer Tools", domain: "jam.dev", mcp_url: "https://mcp.jam.dev/mcp", auth_type: "oauth", docs_url: "https://jam.dev/mcp" },
  { id: "peek", name: "Peek", description: "Access Peek travel and booking services.", category: "Other", domain: "peek.com", mcp_url: "https://mcp.peek.com", auth_type: "oauth", docs_url: "https://www.peek.com/" },
  { id: "turkishtechlab", name: "Turkish Tech Lab", description: "Access Turkish Tech Lab services and data.", category: "Other", domain: "turkishtechlab.com", mcp_url: "https://mcp.turkishtechlab.com/mcp", auth_type: "oauth", docs_url: "https://turkishtechlab.com/" },
  { id: "embedsocial", name: "EmbedSocial", description: "Aggregate and manage social media feeds via EmbedSocial.", category: "Marketing", domain: "embedsocial.com", mcp_url: "https://embedsocial.com/admin/mcp", auth_type: "oauth", docs_url: "https://embedsocial.com/" },
  { id: "peec", name: "Peec", description: "Access Peec services and data.", category: "Other", domain: "peec.ai", mcp_url: "https://api.peec.ai/mcp", auth_type: "oauth", docs_url: "https://peec.ai/" },
  { id: "mem-ai", name: "Mem", description: "Manage notes and knowledge via Mem.", category: "Productivity", domain: "mem.ai", mcp_url: "https://mcp.mem.ai/mcp", auth_type: "oauth", docs_url: "https://mem.ai/mcp" },
  { id: "floot", name: "Floot", description: "Access Floot services and data.", category: "Other", domain: "floot.com", mcp_url: "https://mcp.floot.com/mcp", auth_type: "oauth", docs_url: "https://floot.com/" },
  { id: "tamg-mcp", name: "Booking.com", description: "Search and access hotel and accommodation listings via Booking.com.", category: "Other", domain: "booking.com", mcp_url: "https://production.ai-mcp-extensibility-prd.tamg.cloud/ogMvjY4De1G7CiHanMOAgddl/mcp", auth_type: "oauth", docs_url: "https://www.booking.com/" },
  { id: "flat-hunt", name: "FlatHunt", description: "Search and access flat and rental listings via FlatHunt.", category: "Other", domain: "flat-hunt.com", mcp_url: "https://mcp.flat-hunt.com/mcp", auth_type: "oauth", docs_url: "https://flat-hunt.com/" },
  { id: "similarweb", name: "Similarweb", description: "Connect Similarweb tools and data through its remote MCP server.", category: "Analytics", domain: "similarweb.com", mcp_url: "https://mcp.similarweb.com", auth_type: "oauth", docs_url: "https://similarweb.com/" },
  { id: "wispr-flow", name: "Wispr Flow", description: "Connect Wispr Flow tools and data through its remote MCP server.", category: "Productivity", domain: "wisprflow.ai", mcp_url: "https://api.wisprflow.ai/connect/mcp", auth_type: "oauth", docs_url: "https://wisprflow.ai/" },
  { id: "tiktok-ads", name: "TikTok Ads", description: "Connect TikTok Ads tools and data through its remote MCP server.", category: "Marketing", domain: "tiktok.com", mcp_url: "https://business-api.tiktok.com/open_mcp/tt-ads-mcp-layer-anthropic", auth_type: "oauth", docs_url: "https://tiktok.com/" },
  { id: "opus-pro", name: "Opus Pro", description: "Connect Opus Pro tools and data through its remote MCP server.", category: "Video", domain: "opus.pro", mcp_url: "https://api.opus.pro/api/mcp", auth_type: "oauth", docs_url: "https://opus.pro/" },
  { id: "windsor-ai", name: "Windsor.ai", description: "Connect Windsor.ai tools and data through its remote MCP server.", category: "Analytics", domain: "windsor.ai", mcp_url: "https://mcp.windsor.ai", auth_type: "oauth", docs_url: "https://windsor.ai/" },
  { id: "pandadoc", name: "PandaDoc", description: "Connect PandaDoc tools and data through its remote MCP server.", category: "Productivity", domain: "pandadoc.com", mcp_url: "https://mcp.pandadoc.com/v1/mcp", auth_type: "oauth", docs_url: "https://pandadoc.com/" },
  { id: "alphaxiv", name: "AlphaXiv", description: "Connect AlphaXiv tools and data through its remote MCP server.", category: "Research", domain: "alphaxiv.org", mcp_url: "https://api.alphaxiv.org/mcp/v1", auth_type: "oauth", docs_url: "https://alphaxiv.org/" },
  { id: "meltwater", name: "Meltwater", description: "Connect Meltwater tools and data through its remote MCP server.", category: "Marketing", domain: "meltwater.com", mcp_url: "https://api.meltwater.com/v2/mcp", auth_type: "oauth", docs_url: "https://meltwater.com/" },
  { id: "pylon", name: "Pylon", description: "Connect Pylon tools and data through its remote MCP server.", category: "Customer Support", domain: "usepylon.com", mcp_url: "https://mcp.usepylon.com/", auth_type: "oauth", docs_url: "https://usepylon.com/" },
  { id: "v0", name: "v0", description: "Connect v0 tools and data through its remote MCP server.", category: "Developer Tools", domain: "v0.app", mcp_url: "https://v0.app/api/mcp", auth_type: "oauth", docs_url: "https://v0.app/" },
  { id: "evernote", name: "Evernote", description: "Connect Evernote tools and data through its remote MCP server.", category: "Productivity", domain: "evernote.com", mcp_url: "https://mcp.evernote.com/mcp", auth_type: "oauth", docs_url: "https://evernote.com/" },
  { id: "deel", name: "Deel", description: "Connect Deel tools and data through its remote MCP server.", category: "HR", domain: "deel.com", mcp_url: "https://api.letsdeel.com/mcp", auth_type: "oauth", docs_url: "https://deel.com/" },
  { id: "etoro", name: "eToro", description: "Connect eToro tools and data through its remote MCP server.", category: "Finance", domain: "etoro.com", mcp_url: "https://mcp.public-api.etoro.com/", auth_type: "oauth", docs_url: "https://etoro.com/" },
  { id: "felt", name: "Felt", description: "Connect Felt tools and data through its remote MCP server.", category: "Maps", domain: "felt.com", mcp_url: "https://felt.com/mcp", auth_type: "oauth", docs_url: "https://felt.com/" },
  { id: "razorpay", name: "Razorpay", description: "Connect Razorpay tools and data through its remote MCP server.", category: "Payments", domain: "razorpay.com", mcp_url: "https://mcp.razorpay.com/mcp", auth_type: "oauth", docs_url: "https://razorpay.com/" },
  { id: "seamless-ai", name: "Seamless.AI", description: "Connect Seamless.AI tools and data through its remote MCP server.", category: "Sales", domain: "seamless.ai", mcp_url: "https://mcp.seamless.ai/mcp", auth_type: "oauth", docs_url: "https://seamless.ai/" },
  { id: "rootly", name: "Rootly", description: "Connect Rootly tools and data through its remote MCP server.", category: "Monitoring", domain: "rootly.com", mcp_url: "https://mcp.rootly.com/mcp", auth_type: "oauth", docs_url: "https://rootly.com/" },
  { id: "digits", name: "Digits", description: "Connect Digits tools and data through its remote MCP server.", category: "Finance", domain: "digits.com", mcp_url: "https://api.digits.com/mcp", auth_type: "oauth", docs_url: "https://digits.com/" },
  { id: "gocardless", name: "GoCardless", description: "Connect GoCardless tools and data through its remote MCP server.", category: "Payments", domain: "gocardless.com", mcp_url: "https://mcp.gocardless.com", auth_type: "oauth", docs_url: "https://gocardless.com/" },
  { id: "brand24", name: "Brand24", description: "Connect Brand24 tools and data through its remote MCP server.", category: "Marketing", domain: "brand24.com", mcp_url: "https://mcp.brand24.com/v1/mcp", auth_type: "oauth", docs_url: "https://brand24.com/" },
  { id: "roboflow", name: "Roboflow", description: "Connect Roboflow tools and data through its remote MCP server.", category: "AI/ML", domain: "roboflow.com", mcp_url: "https://mcp.roboflow.com/mcp", auth_type: "oauth", docs_url: "https://roboflow.com/" },
  { id: "kajabi", name: "Kajabi", description: "Connect Kajabi tools and data through its remote MCP server.", category: "Education", domain: "kajabi.com", mcp_url: "https://mcp.kajabi.com/mcp", auth_type: "oauth", docs_url: "https://kajabi.com/" },
  { id: "llamaindex", name: "LlamaIndex", description: "Connect LlamaIndex tools and data through its remote MCP server.", category: "AI/ML", domain: "llamaindex.ai", mcp_url: "https://mcp.llamaindex.ai/mcp", auth_type: "oauth", docs_url: "https://llamaindex.ai/" },
  { id: "luminpdf", name: "Lumin", description: "Connect Lumin tools and data through its remote MCP server.", category: "Productivity", domain: "luminpdf.com", mcp_url: "https://mcp.luminpdf.com/mcp", auth_type: "oauth", docs_url: "https://luminpdf.com/" },
  { id: "planning-center", name: "Planning Center", description: "Connect Planning Center tools and data through its remote MCP server.", category: "Productivity", domain: "planningcenteronline.com", mcp_url: "https://mcp.planningcenteronline.com/mcp", auth_type: "oauth", docs_url: "https://planningcenteronline.com/" },
  { id: "angellist", name: "AngelList", description: "Connect AngelList tools and data through its remote MCP server.", category: "Finance", domain: "angellist.com", mcp_url: "https://mcp.angellist.com/mcp", auth_type: "oauth", docs_url: "https://angellist.com/" },
  { id: "quicknode", name: "QuickNode", description: "Connect QuickNode tools and data through its remote MCP server.", category: "Developer Tools", domain: "quicknode.com", mcp_url: "https://mcp.quicknode.com/mcp", auth_type: "oauth", docs_url: "https://quicknode.com/" },
  { id: "blazesql", name: "BlazeSQL", description: "Connect BlazeSQL tools and data through its remote MCP server.", category: "Databases", domain: "blazesql.com", mcp_url: "https://claude.blazesql.com/", auth_type: "oauth", docs_url: "https://blazesql.com/" },
  { id: "zocks", name: "Zocks", description: "Connect Zocks tools and data through its remote MCP server.", category: "Sales", domain: "zocks.io", mcp_url: "https://mcp.zocks.io/v1/mcp", auth_type: "oauth", docs_url: "https://zocks.io/" },
  { id: "chartmogul", name: "ChartMogul", description: "Connect ChartMogul tools and data through its remote MCP server.", category: "Analytics", domain: "chartmogul.com", mcp_url: "https://mcp.chartmogul.com/", auth_type: "oauth", docs_url: "https://chartmogul.com/" },
  { id: "livestorm", name: "Livestorm", description: "Connect Livestorm tools and data through its remote MCP server.", category: "Marketing", domain: "livestorm.co", mcp_url: "https://mcp.livestorm.co/mcp", auth_type: "oauth", docs_url: "https://livestorm.co/" },
  { id: "zillow", name: "Zillow", description: "Connect Zillow tools and data through its remote MCP server.", category: "Real Estate", domain: "zillow.com", mcp_url: "https://mcp.zillow.com/api/v2", auth_type: "oauth", docs_url: "https://zillow.com/" },
  { id: "cometchat", name: "CometChat", description: "Connect CometChat tools and data through its remote MCP server.", category: "Communication", domain: "cometchat.com", mcp_url: "https://mcp.cometchat.com/mcp", auth_type: "oauth", docs_url: "https://cometchat.com/" },
  { id: "definely", name: "Definely", description: "Connect Definely tools and data through its remote MCP server.", category: "Legal", domain: "definely.com", mcp_url: "https://mcp.app.definely.com", auth_type: "oauth", docs_url: "https://definely.com/" },
  { id: "tixel", name: "Tixel", description: "Connect Tixel tools and data through its remote MCP server.", category: "Events", domain: "tixel.com", mcp_url: "https://mcp-v1.tixel.com/mcp", auth_type: "oauth", docs_url: "https://tixel.com/" },
  { id: "cloze", name: "Cloze", description: "Connect Cloze tools and data through its remote MCP server.", category: "CRM", domain: "cloze.com", mcp_url: "https://api.cloze.com/v1/mcp", auth_type: "oauth", docs_url: "https://cloze.com/" },
  { id: "hubstaff", name: "Hubstaff", description: "Connect Hubstaff tools and data through its remote MCP server.", category: "HR", domain: "hubstaff.com", mcp_url: "https://mcp.hubstaff.com/", auth_type: "oauth", docs_url: "https://hubstaff.com/" },
  { id: "voluum", name: "Voluum", description: "Connect Voluum tools and data through its remote MCP server.", category: "Marketing", domain: "voluum.com", mcp_url: "https://mcp.voluum.com/mcp", auth_type: "oauth", docs_url: "https://voluum.com/" },
  { id: "bonsai", name: "Bonsai", description: "Connect Bonsai tools and data through its remote MCP server.", category: "Finance", domain: "hellobonsai.com", mcp_url: "https://mcp.hellobonsai.com/mcp", auth_type: "oauth", docs_url: "https://hellobonsai.com/" },
  { id: "sprites", name: "Sprites", description: "Connect Sprites tools and data through its remote MCP server.", category: "Developer Tools", domain: "sprites.dev", mcp_url: "https://sprites.dev/mcp", auth_type: "oauth", docs_url: "https://sprites.dev/" },
  { id: "extend-ai", name: "Extend AI", description: "Connect Extend AI tools and data through its remote MCP server.", category: "AI/ML", domain: "extend.ai", mcp_url: "https://mcp.extend.ai/mcp", auth_type: "oauth", docs_url: "https://extend.ai/" },
  { id: "bolna", name: "Bolna", description: "Connect Bolna tools and data through its remote MCP server.", category: "AI/ML", domain: "bolna.ai", mcp_url: "https://mcp.bolna.ai/api/connector/mcp", auth_type: "oauth", docs_url: "https://bolna.ai/" },
  { id: "mollie", name: "Mollie", description: "Connect Mollie tools and data through its remote MCP server.", category: "Payments", domain: "mollie.com", mcp_url: "https://mcp.mollie.com/mcp", auth_type: "oauth", docs_url: "https://mollie.com/" },
  { id: "chatbase", name: "Chatbase", description: "Connect Chatbase tools and data through its remote MCP server.", category: "AI/ML", domain: "chatbase.co", mcp_url: "https://mcp.chatbase.co/api/mcp", auth_type: "oauth", docs_url: "https://chatbase.co/" },
  { id: "agility-cms", name: "Agility CMS", description: "Connect Agility CMS tools and data through its remote MCP server.", category: "Developer Tools", domain: "agilitycms.com", mcp_url: "https://mcp.agilitycms.com/api/mcp", auth_type: "oauth", docs_url: "https://agilitycms.com/" },
  { id: "papermark", name: "Papermark", description: "Connect Papermark tools and data through its remote MCP server.", category: "Productivity", domain: "papermark.com", mcp_url: "https://mcp.papermark.com/mcp", auth_type: "oauth", docs_url: "https://papermark.com/" },
  { id: "belvo", name: "Belvo", description: "Connect Belvo tools and data through its remote MCP server.", category: "Finance", domain: "belvo.com", mcp_url: "https://panorama-mcp.belvo.com/mcp", auth_type: "oauth", docs_url: "https://belvo.com/" },
  { id: "plotly", name: "Plotly", description: "Connect Plotly tools and data through its remote MCP server.", category: "Analytics", domain: "plotly.com", mcp_url: "https://cloud.plotly.com/_mcp", auth_type: "oauth", docs_url: "https://plotly.com/" },
  { id: "higgsfield", name: "Higgsfield", description: "Connect Higgsfield tools and data through its remote MCP server.", category: "Video", domain: "higgsfield.ai", mcp_url: "https://claude-mcp.higgsfield.ai/mcp", auth_type: "oauth", docs_url: "https://higgsfield.ai/" },
  { id: "picsart", name: "Picsart", description: "Connect Picsart tools and data through its remote MCP server.", category: "Creative", domain: "picsart.com", mcp_url: "https://api.picsart.com/connectors/export/mcp", auth_type: "oauth", docs_url: "https://picsart.com/" },
  { id: "runway", name: "Runway", description: "Connect Runway tools and data through its remote MCP server.", category: "Video", domain: "runwayml.com", mcp_url: "https://mcp.runwayml.com/export/mcp", auth_type: "oauth", docs_url: "https://runwayml.com/" },
  { id: "finary", name: "Finary", description: "Connect Finary tools and data through its remote MCP server.", category: "Finance", domain: "finary.com", mcp_url: "https://public-api.finary.com/mcp", auth_type: "oauth", docs_url: "https://finary.com/" },
  { id: "slite", name: "Slite", description: "Connect Slite tools and data through its remote MCP server.", category: "Productivity", domain: "slite.com", mcp_url: "https://api.slite.com/mcp", auth_type: "oauth", docs_url: "https://slite.com/" },
  { id: "seranking", name: "SE Ranking", description: "Connect SE Ranking tools and data through its remote MCP server.", category: "Marketing", domain: "seranking.com", mcp_url: "https://api.seranking.com/mcp", auth_type: "oauth", docs_url: "https://seranking.com/" },
  { id: "zernio", name: "Zernio", description: "Connect Zernio tools and data through its remote MCP server.", category: "Marketing", domain: "zernio.com", mcp_url: "https://mcp.zernio.com/mcp", auth_type: "oauth", docs_url: "https://zernio.com/" },
  { id: "jamie", name: "Jamie", description: "Connect Jamie tools and data through its remote MCP server.", category: "Productivity", domain: "meetjamie.ai", mcp_url: "https://mcp.meetjamie.ai/mcp", auth_type: "oauth", docs_url: "https://meetjamie.ai/" },
  { id: "massive", name: "Massive", description: "Connect Massive tools and data through its remote MCP server.", category: "Finance", domain: "massive.com", mcp_url: "https://mcp.massive.com/", auth_type: "oauth", docs_url: "https://massive.com/" },
  { id: "logrocket", name: "LogRocket", description: "Connect LogRocket tools and data through its remote MCP server.", category: "Monitoring", domain: "logrocket.com", mcp_url: "https://mcp.logrocket.com/mcp", auth_type: "oauth", docs_url: "https://logrocket.com/" },
  { id: "respond-io", name: "respond.io", description: "Connect respond.io tools and data through its remote MCP server.", category: "Communication", domain: "respond.io", mcp_url: "https://mcp.respond.io/mcp", auth_type: "oauth", docs_url: "https://respond.io/" },
  { id: "bubble", name: "Bubble", description: "Connect Bubble tools and data through its remote MCP server.", category: "Developer Tools", domain: "bubble.io", mcp_url: "https://mcp.bubble.io/mcp", auth_type: "oauth", docs_url: "https://bubble.io/" },
  { id: "hyros", name: "Hyros", description: "Connect Hyros tools and data through its remote MCP server.", category: "Marketing", domain: "hyros.com", mcp_url: "https://mcp.hyros.com/mcp", auth_type: "oauth", docs_url: "https://hyros.com/" },
  { id: "recruitcrm", name: "Recruit CRM", description: "Connect Recruit CRM tools and data through its remote MCP server.", category: "Recruiting", domain: "recruitcrm.io", mcp_url: "https://agent.recruitcrm.io/mcp", auth_type: "oauth", docs_url: "https://recruitcrm.io/" },
  { id: "surferseo", name: "Surfer SEO", description: "Connect Surfer SEO tools and data through its remote MCP server.", category: "Marketing", domain: "surferseo.com", mcp_url: "https://mcp.surferseo.com/mcp", auth_type: "oauth", docs_url: "https://surferseo.com/" },
  { id: "noibu", name: "Noibu", description: "Connect Noibu tools and data through its remote MCP server.", category: "Monitoring", domain: "noibu.com", mcp_url: "https://mcp.noibu.com/mcp", auth_type: "oauth", docs_url: "https://noibu.com/" },
  { id: "brightlocal", name: "BrightLocal", description: "Connect BrightLocal tools and data through its remote MCP server.", category: "Marketing", domain: "brightlocal.com", mcp_url: "https://mcp.brightlocal.com/mcp", auth_type: "oauth", docs_url: "https://brightlocal.com/" },
  { id: "meetgeek", name: "MeetGeek", description: "Connect MeetGeek tools and data through its remote MCP server.", category: "Productivity", domain: "meetgeek.ai", mcp_url: "https://mcp.meetgeek.ai/mcp", auth_type: "oauth", docs_url: "https://meetgeek.ai/" },
  { id: "unbounce", name: "Unbounce", description: "Connect Unbounce tools and data through its remote MCP server.", category: "Marketing", domain: "unbounce.com", mcp_url: "https://mcp.unbounce.com/mcp?experimental=true", auth_type: "oauth", docs_url: "https://unbounce.com/" },
  { id: "supademo", name: "Supademo", description: "Connect Supademo tools and data through its remote MCP server.", category: "Marketing", domain: "supademo.com", mcp_url: "https://mcp.supademo.com/mcp", auth_type: "oauth", docs_url: "https://supademo.com/" },
  { id: "clickfunnels", name: "ClickFunnels", description: "Connect ClickFunnels tools and data through its remote MCP server.", category: "Marketing", domain: "clickfunnels.com", mcp_url: "https://agents.myclickfunnels.com/mcp", auth_type: "oauth", docs_url: "https://clickfunnels.com/" },
  { id: "nifty", name: "Nifty", description: "Connect Nifty tools and data through its remote MCP server.", category: "Project Management", domain: "nifty.ai", mcp_url: "https://api.nifty.ai/api/mcp", auth_type: "oauth", docs_url: "https://nifty.ai/" },
  { id: "icons8", name: "Icons8", description: "Connect Icons8 tools and data through its remote MCP server.", category: "Creative", domain: "icons8.com", mcp_url: "https://mcp.icons8.com/mcp", auth_type: "oauth", docs_url: "https://icons8.com/" },
  { id: "databox", name: "Databox", description: "Connect Databox tools and data through its remote MCP server.", category: "Analytics", domain: "databox.com", mcp_url: "https://mcp.databox.com/mcp", auth_type: "oauth", docs_url: "https://databox.com/" },
  { id: "aweber", name: "AWeber", description: "Connect AWeber tools and data through its remote MCP server.", category: "Email", domain: "aweber.com", mcp_url: "https://mcp.aweber.com/mcp", auth_type: "oauth", docs_url: "https://aweber.com/" },
  { id: "superlist", name: "Superlist", description: "Connect Superlist tools and data through its remote MCP server.", category: "Productivity", domain: "superlist.com", mcp_url: "https://app.superlist.com/mcp", auth_type: "oauth", docs_url: "https://superlist.com/" },
  { id: "visible", name: "Visible", description: "Connect Visible tools and data through its remote MCP server.", category: "Finance", domain: "visible.vc", mcp_url: "https://api.visible.vc/mcp", auth_type: "oauth", docs_url: "https://visible.vc/" },
  { id: "maze", name: "Maze", description: "Connect Maze tools and data through its remote MCP server.", category: "Analytics", domain: "maze.co", mcp_url: "https://connect.maze.co/mcp", auth_type: "oauth", docs_url: "https://maze.co/" },
  { id: "smartsuite", name: "SmartSuite", description: "Connect SmartSuite tools and data through its remote MCP server.", category: "Project Management", domain: "smartsuite.com", mcp_url: "https://app.smartsuite.com/v1/mcp", auth_type: "oauth", docs_url: "https://smartsuite.com/" },
  { id: "spaceship", name: "Spaceship", description: "Connect Spaceship tools and data through its remote MCP server.", category: "Developer Tools", domain: "spaceship.com", mcp_url: "https://connector-mcp.spaceship.com/mcp", auth_type: "oauth", docs_url: "https://spaceship.com/" },
  { id: "nango", name: "Nango", description: "Connect Nango tools and data through its remote MCP server.", category: "Developer Tools", domain: "nango.dev", mcp_url: "https://mcp.nango.dev/mcp", auth_type: "oauth", docs_url: "https://nango.dev/" },
  { id: "mailersend", name: "MailerSend", description: "Connect MailerSend tools and data through its remote MCP server.", category: "Email", domain: "mailersend.com", mcp_url: "https://mcp.mailersend.com/mcp", auth_type: "oauth", docs_url: "https://mailersend.com/" },
  { id: "textmagic", name: "Textmagic", description: "Connect Textmagic tools and data through its remote MCP server.", category: "Communication", domain: "textmagic.com", mcp_url: "https://mcp.textmagic.com/", auth_type: "oauth", docs_url: "https://textmagic.com/" },
  { id: "zylo", name: "Zylo", description: "Connect Zylo tools and data through its remote MCP server.", category: "Finance", domain: "zylo.com", mcp_url: "https://api.zylo.com/mcp", auth_type: "oauth", docs_url: "https://zylo.com/" },
  { id: "clerky", name: "Clerky", description: "Connect Clerky tools and data through its remote MCP server.", category: "Legal", domain: "clerky.com", mcp_url: "https://mcp.clerky.com/mcp", auth_type: "oauth", docs_url: "https://clerky.com/" },
  { id: "bannerbear", name: "Bannerbear", description: "Connect Bannerbear tools and data through its remote MCP server.", category: "Creative", domain: "bannerbear.com", mcp_url: "https://mcp.bannerbear.com/?chat=true", auth_type: "oauth", docs_url: "https://bannerbear.com/" },
  { id: "reftab", name: "Reftab", description: "Connect Reftab tools and data through its remote MCP server.", category: "Operations", domain: "reftab.com", mcp_url: "https://mcp.reftab.com/mcp", auth_type: "oauth", docs_url: "https://reftab.com/" },
  { id: "consensus", name: "Consensus", description: "Connect Consensus tools and data through its remote MCP server.", category: "Research", domain: "consensus.app", mcp_url: "https://mcp.consensus.app/mcp", auth_type: "oauth", docs_url: "https://consensus.app/" },
  { id: "plaud", name: "PLAUD", description: "Connect PLAUD tools and data through its remote MCP server.", category: "Productivity", domain: "plaud.ai", mcp_url: "https://mcp.plaud.ai/mcp", auth_type: "oauth", docs_url: "https://plaud.ai/" },
  { id: "mobbin", name: "Mobbin", description: "Connect Mobbin tools and data through its remote MCP server.", category: "Design", domain: "mobbin.com", mcp_url: "https://api.mobbin.com/mcp", auth_type: "oauth", docs_url: "https://mobbin.com/" },
  { id: "lucid", name: "Lucid", description: "Connect Lucid tools and data through its remote MCP server.", category: "Productivity", domain: "lucid.app", mcp_url: "https://mcp.lucid.app/mcp", auth_type: "oauth", docs_url: "https://lucid.app/" },
  { id: "fullstory", name: "FullStory", description: "Connect FullStory tools and data through its remote MCP server.", category: "Analytics", domain: "fullstory.com", mcp_url: "https://api.fullstory.com/mcp/fullstory", auth_type: "oauth", docs_url: "https://fullstory.com/" },
  { id: "enterpret", name: "Enterpret", description: "Connect Enterpret tools and data through its remote MCP server.", category: "Analytics", domain: "enterpret.com", mcp_url: "https://wisdom-api.enterpret.com/server/mcp", auth_type: "oauth", docs_url: "https://enterpret.com/" },
  { id: "sonos", name: "Sonos", description: "Connect Sonos tools and data through its remote MCP server.", category: "Media", domain: "sonos.com", mcp_url: "https://mcp.ws.sonos.com/mcp", auth_type: "oauth", docs_url: "https://sonos.com/" },
  { id: "brandfetch", name: "Brandfetch", description: "Connect Brandfetch tools and data through its remote MCP server.", category: "Marketing", domain: "brandfetch.io", mcp_url: "https://mcp.brandfetch.io/mcp", auth_type: "oauth", docs_url: "https://brandfetch.io/" },
  { id: "circleback", name: "Circleback", description: "Connect Circleback tools and data through its remote MCP server.", category: "Productivity", domain: "circleback.ai", mcp_url: "https://circleback.ai/api/mcp", auth_type: "oauth", docs_url: "https://circleback.ai/" },
  { id: "agentmail", name: "AgentMail", description: "Connect AgentMail tools and data through its remote MCP server.", category: "Email", domain: "agentmail.to", mcp_url: "https://mcp.agentmail.to/mcp", auth_type: "oauth", docs_url: "https://agentmail.to/" },
  { id: "honeycomb", name: "Honeycomb", description: "Connect Honeycomb tools and data through its remote MCP server.", category: "Monitoring", domain: "honeycomb.io", mcp_url: "https://mcp.honeycomb.io/mcp", auth_type: "oauth", docs_url: "https://honeycomb.io/" },
  { id: "godaddy", name: "GoDaddy", description: "Connect GoDaddy tools and data through its remote MCP server.", category: "Developer Tools", domain: "godaddy.com", mcp_url: "https://api.godaddy.com/v1/domains/mcp", auth_type: "oauth", docs_url: "https://godaddy.com/" },
  { id: "superhuman", name: "Superhuman", description: "Connect Superhuman tools and data through its remote MCP server.", category: "Email", domain: "superhuman.com", mcp_url: "https://mcp.mail.superhuman.com/mcp", auth_type: "oauth", docs_url: "https://superhuman.com/" },
  { id: "clickhouse", name: "ClickHouse", description: "Connect ClickHouse tools and data through its remote MCP server.", category: "Databases", domain: "clickhouse.com", mcp_url: "https://mcp.clickhouse.cloud/mcp", auth_type: "oauth", docs_url: "https://clickhouse.com/" },
  { id: "raygun", name: "Raygun", description: "Connect Raygun tools and data through its remote MCP server.", category: "Monitoring", domain: "raygun.com", mcp_url: "https://api.raygun.com/v3/mcp", auth_type: "oauth", docs_url: "https://raygun.com/" },
  { id: "madgicx", name: "Madgicx", description: "Connect Madgicx tools and data through its remote MCP server.", category: "Marketing", domain: "madgicx.com", mcp_url: "https://mcp.madgicx.com/mcp", auth_type: "oauth", docs_url: "https://madgicx.com/" },
  { id: "geckoboard", name: "Geckoboard", description: "Connect Geckoboard tools and data through its remote MCP server.", category: "Analytics", domain: "geckoboard.com", mcp_url: "https://gateway.geckoboard.com/mcp", auth_type: "oauth", docs_url: "https://geckoboard.com/" },
  { id: "dovetail", name: "Dovetail", description: "Connect Dovetail tools and data through its remote MCP server.", category: "Research", domain: "dovetail.com", mcp_url: "https://mcp.withdovetail.com/mcp", auth_type: "oauth", docs_url: "https://dovetail.com/" },
  { id: "flevy", name: "Flevy", description: "Connect Flevy tools and data through its remote MCP server.", category: "Business", domain: "flevy.com", mcp_url: "https://flevy.com/mcp", auth_type: "oauth", docs_url: "https://flevy.com/" },
  { id: "prefetch", name: "Prefetch", description: "Connect Prefetch tools and data through its remote MCP server.", category: "Developer Tools", domain: "prefetch.io", mcp_url: "https://api.prefetch.io/mcp", auth_type: "oauth", docs_url: "https://prefetch.io/" },
  { id: "roadmaphero", name: "RoadmapHero", description: "Connect RoadmapHero tools and data through its remote MCP server.", category: "Project Management", domain: "roadmaphero.com", mcp_url: "https://app.roadmaphero.com/mcp", auth_type: "oauth", docs_url: "https://roadmaphero.com/" },
  { id: "shipstar", name: "ShipStar", description: "Connect ShipStar tools and data through its remote MCP server.", category: "Logistics", domain: "shipstar.ai", mcp_url: "https://mcp.shipstar.ai/mcp", auth_type: "oauth", docs_url: "https://shipstar.ai/" },
  { id: "rows", name: "Rows", description: "Connect Rows tools and data through its remote MCP server.", category: "Analytics", domain: "rows.com", mcp_url: "https://rows.page/mcp", auth_type: "oauth", docs_url: "https://rows.com/" },
  { id: "saturnsql", name: "SaturnSQL", description: "Connect SaturnSQL tools and data through its remote MCP server.", category: "Databases", domain: "saturnsql.com", mcp_url: "https://mcp.saturnsql.com/mcp", auth_type: "oauth", docs_url: "https://saturnsql.com/" },
  { id: "sportstatsapi", name: "SportStatsAPI", description: "Connect SportStatsAPI tools and data through its remote MCP server.", category: "Sports", domain: "sportstatsapi.com", mcp_url: "https://mcp.sportstatsapi.com/mcp", auth_type: "oauth", docs_url: "https://sportstatsapi.com/" },
  { id: "unthread", name: "Unthread", description: "Connect Unthread tools and data through its remote MCP server.", category: "Communication", domain: "unthread.io", mcp_url: "https://app.unthread.io/api/mcp", auth_type: "oauth", docs_url: "https://unthread.io/" },
  { id: "wireflow", name: "Wireflow", description: "Connect Wireflow tools and data through its remote MCP server.", category: "Design", domain: "wireflow.ai", mcp_url: "https://www.wireflow.ai/api/mcp", auth_type: "oauth", docs_url: "https://wireflow.ai/" },
  { id: "shortcut", name: "Shortcut", description: "Connect Shortcut tools and data through its remote MCP server.", category: "Project Management", domain: "shortcut.com", mcp_url: "https://mcp.shortcut.com/mcp", auth_type: "oauth", docs_url: "https://shortcut.com/" },
  { id: "typefully", name: "Typefully", description: "Connect Typefully tools and data through its remote MCP server.", category: "Marketing", domain: "typefully.com", mcp_url: "https://mcp.typefully.com/mcp", auth_type: "oauth", docs_url: "https://typefully.com/" },
  { id: "eraser", name: "Eraser", description: "Connect Eraser tools and data through its remote MCP server.", category: "Developer Tools", domain: "eraser.io", mcp_url: "https://app.eraser.io/api/mcp", auth_type: "oauth", docs_url: "https://eraser.io/" },
  { id: "ticktick", name: "TickTick", description: "Connect TickTick tools and data through its remote MCP server.", category: "Productivity", domain: "ticktick.com", mcp_url: "https://mcp.ticktick.com", auth_type: "oauth", docs_url: "https://ticktick.com/" },
  { id: "15five", name: "15Five", description: "Connect 15Five tools and data through its remote MCP server.", category: "HR", domain: "15five.com", mcp_url: "https://my.15five.com/mcp", auth_type: "oauth", docs_url: "https://15five.com/" },
  { id: "vibeseo", name: "VibeSEO", description: "Connect VibeSEO tools and data through its remote MCP server.", category: "Marketing", domain: "vibeseo.dev", mcp_url: "https://mcp.vibeseo.dev/mcp", auth_type: "oauth", docs_url: "https://vibeseo.dev/" },
  { id: "admetrics", name: "Admetrics", description: "Connect Admetrics tools and data through its remote MCP server.", category: "Marketing", domain: "admetrics.io", mcp_url: "https://api.admetrics.io/mcp", auth_type: "oauth", docs_url: "https://admetrics.io/" },
  { id: "aeondata", name: "Aeon Data", description: "Connect Aeon Data tools and data through its remote MCP server.", category: "Analytics", domain: "aeondata.io", mcp_url: "https://aeondata.io/mcp", auth_type: "oauth", docs_url: "https://aeondata.io/" },
  { id: "agorapulse", name: "Agorapulse", description: "Connect Agorapulse tools and data through its remote MCP server.", category: "Marketing", domain: "agorapulse.com", mcp_url: "https://api.openmcp.agorapulse.com/mcp", auth_type: "oauth", docs_url: "https://agorapulse.com/" },
  { id: "ai2sql", name: "AI2SQL", description: "Connect AI2SQL tools and data through its remote MCP server.", category: "Databases", domain: "ai2sql.io", mcp_url: "https://builder.ai2sql.io/api/claude-mcp", auth_type: "oauth", docs_url: "https://ai2sql.io/" },
  { id: "bettership", name: "BetterShip", description: "Connect BetterShip tools and data through its remote MCP server.", category: "Logistics", domain: "bettership.ai", mcp_url: "https://api.bettership.ai/mcp", auth_type: "oauth", docs_url: "https://bettership.ai/" },
  { id: "brainfish", name: "Brainfish", description: "Connect Brainfish tools and data through its remote MCP server.", category: "Customer Support", domain: "brainfi.sh", mcp_url: "https://mcp.brainfi.sh/", auth_type: "oauth", docs_url: "https://brainfi.sh/" },
  { id: "brandefense", name: "Brandefense", description: "Connect Brandefense tools and data through its remote MCP server.", category: "Security", domain: "brandefense.io", mcp_url: "https://mcp.brandefense.io/plugins/mcp", auth_type: "oauth", docs_url: "https://brandefense.io/" },
  { id: "brapi", name: "brapi", description: "Connect brapi tools and data through its remote MCP server.", category: "Finance", domain: "brapi.dev", mcp_url: "https://brapi.dev/api/mcp/mcp", auth_type: "oauth", docs_url: "https://brapi.dev/" },
  { id: "briefcase", name: "Briefcase", description: "Connect Briefcase tools and data through its remote MCP server.", category: "Finance", domain: "briefcase.so", mcp_url: "https://api.briefcase.so/mcp", auth_type: "oauth", docs_url: "https://briefcase.so/" },
  { id: "buzzlytics", name: "Buzzlytics", description: "Connect Buzzlytics tools and data through its remote MCP server.", category: "Marketing", domain: "buzzlytics.io", mcp_url: "https://api.buzzlytics.io/mcp", auth_type: "oauth", docs_url: "https://buzzlytics.io/" },
  { id: "chargehub", name: "ChargeHub", description: "Connect ChargeHub tools and data through its remote MCP server.", category: "Automotive", domain: "chargehub.com", mcp_url: "https://mcp.chargehub.com/mcp", auth_type: "oauth", docs_url: "https://chargehub.com/" },
  { id: "cloudconvert", name: "CloudConvert", description: "Connect CloudConvert tools and data through its remote MCP server.", category: "Developer Tools", domain: "cloudconvert.com", mcp_url: "https://mcp.cloudconvert.com/", auth_type: "oauth", docs_url: "https://cloudconvert.com/" },
  { id: "document360", name: "Document360", description: "Connect Document360 tools and data through its remote MCP server.", category: "Productivity", domain: "document360.io", mcp_url: "https://mcp.document360.io/mcp", auth_type: "oauth", docs_url: "https://document360.io/" },
  { id: "databuddy", name: "DataBuddy", description: "Connect DataBuddy tools and data through its remote MCP server.", category: "Analytics", domain: "databuddy.cc", mcp_url: "https://api.databuddy.cc/v1/mcp", auth_type: "oauth", docs_url: "https://databuddy.cc/" },
  { id: "datasets-ai", name: "Datasets.ai", description: "Connect Datasets.ai tools and data through its remote MCP server.", category: "Analytics", domain: "datasets.ai", mcp_url: "https://api.datasets.ai/mcp", auth_type: "oauth", docs_url: "https://datasets.ai/" },
  { id: "dealflowpro", name: "DealflowPro", description: "Connect DealflowPro tools and data through its remote MCP server.", category: "Finance", domain: "dealflowpro.io", mcp_url: "https://dealflowpro.io/mcp", auth_type: "oauth", docs_url: "https://dealflowpro.io/" },
  { id: "deformity", name: "Deformity", description: "Connect Deformity tools and data through its remote MCP server.", category: "Productivity", domain: "deformity.ai", mcp_url: "https://deformity.ai/api/mcp", auth_type: "oauth", docs_url: "https://deformity.ai/" },
  { id: "diarize", name: "Diarize", description: "Connect Diarize tools and data through its remote MCP server.", category: "AI/ML", domain: "diarize.io", mcp_url: "https://diarize.io/mcp", auth_type: "oauth", docs_url: "https://diarize.io/" },
  { id: "dover", name: "Dover", description: "Connect Dover tools and data through its remote MCP server.", category: "Recruiting", domain: "dover.com", mcp_url: "https://app.dover.com/mcp", auth_type: "oauth", docs_url: "https://dover.com/" },
  { id: "flowise", name: "Flowise", description: "Connect Flowise tools and data through its remote MCP server.", category: "AI/ML", domain: "flowwise.dev", mcp_url: "https://app.flowwise.dev/mcp", auth_type: "oauth", docs_url: "https://flowwise.dev/" },
  { id: "flowstep", name: "Flowstep", description: "Connect Flowstep tools and data through its remote MCP server.", category: "Design", domain: "flowstep.ai", mcp_url: "https://api.flowstep.ai/mcp", auth_type: "oauth", docs_url: "https://flowstep.ai/" },
  { id: "fluidcrm", name: "FluidCRM", description: "Connect FluidCRM tools and data through its remote MCP server.", category: "CRM", domain: "fluidcrm.io", mcp_url: "https://mcp.fluidcrm.io/mcp", auth_type: "oauth", docs_url: "https://fluidcrm.io/" },
  { id: "fluxmail", name: "FluxMail", description: "Connect FluxMail tools and data through its remote MCP server.", category: "Email", domain: "fluxmail.ai", mcp_url: "https://cloud.fluxmail.ai/mcp", auth_type: "oauth", docs_url: "https://fluxmail.ai/" },
  { id: "foodready", name: "FoodReady", description: "Connect FoodReady tools and data through its remote MCP server.", category: "Business", domain: "foodready.ai", mcp_url: "https://api.foodready.ai/api/v1/mcp", auth_type: "oauth", docs_url: "https://foodready.ai/" },
  { id: "flowcrews", name: "Flowcrews", description: "Connect Flowcrews tools and data through its remote MCP server.", category: "Productivity", domain: "flowcrews.com", mcp_url: "https://www.flowcrews.com/mcp", auth_type: "oauth", docs_url: "https://flowcrews.com/" },
  { id: "flownato", name: "Flownato", description: "Connect Flownato tools and data through its remote MCP server.", category: "Automation", domain: "flownato.com", mcp_url: "https://agent.flownato.com/mcp", auth_type: "oauth", docs_url: "https://flownato.com/" },
  { id: "fluix", name: "Fluix", description: "Connect Fluix tools and data through its remote MCP server.", category: "Productivity", domain: "fluix.io", mcp_url: "https://mcp.fluix.io/mcp", auth_type: "oauth", docs_url: "https://fluix.io/" },
  { id: "folloze", name: "Folloze", description: "Connect Folloze tools and data through its remote MCP server.", category: "Marketing", domain: "folloze.com", mcp_url: "https://mcp.folloze.com/mcp", auth_type: "oauth", docs_url: "https://folloze.com/" },
  { id: "folkso", name: "Folkso", description: "Connect Folkso tools and data through its remote MCP server.", category: "CRM", domain: "folkso.app", mcp_url: "https://folkso.app/api/mcp", auth_type: "oauth", docs_url: "https://folkso.app/" },
  { id: "freddy-coach", name: "Freddy Coach", description: "Connect Freddy Coach tools and data through its remote MCP server.", category: "Education", domain: "freddy.coach", mcp_url: "https://freddy.coach/mcp", auth_type: "oauth", docs_url: "https://freddy.coach/" },
  { id: "fundra", name: "Fundra", description: "Connect Fundra tools and data through its remote MCP server.", category: "Finance", domain: "fundra.com", mcp_url: "https://mcp.fundra.com/mcp", auth_type: "oauth", docs_url: "https://fundra.com/" },
  { id: "genwave", name: "Genwave", description: "Connect Genwave tools and data through its remote MCP server.", category: "AI/ML", domain: "genwave.ai", mcp_url: "https://mcp.genwave.ai/mcp", auth_type: "oauth", docs_url: "https://genwave.ai/" },
  { id: "getwhys", name: "GetWhys", description: "Connect GetWhys tools and data through its remote MCP server.", category: "Sales", domain: "getwhys.io", mcp_url: "https://api.getwhys.io/mcp/org", auth_type: "oauth", docs_url: "https://getwhys.io/" },
  { id: "gitcms", name: "GitCMS", description: "Connect GitCMS tools and data through its remote MCP server.", category: "Developer Tools", domain: "gitcms.dev", mcp_url: "https://mcp.gitcms.dev/", auth_type: "oauth", docs_url: "https://gitcms.dev/" },
  { id: "glaciergrid", name: "GlacierGrid", description: "Connect GlacierGrid tools and data through its remote MCP server.", category: "Operations", domain: "glaciergrid.com", mcp_url: "https://mcp.glaciergrid.com/mcp", auth_type: "oauth", docs_url: "https://glaciergrid.com/" },
  { id: "guruwalk", name: "GuruWalk", description: "Connect GuruWalk tools and data through its remote MCP server.", category: "Travel", domain: "guruwalk.com", mcp_url: "https://back.guruwalk.com/mcp", auth_type: "oauth", docs_url: "https://guruwalk.com/" },
  { id: "hoppier", name: "Hoppier", description: "Connect Hoppier tools and data through its remote MCP server.", category: "HR", domain: "hoppier.com", mcp_url: "https://app.hoppier.com/api/mcp/v1", auth_type: "oauth", docs_url: "https://hoppier.com/" },
  { id: "hubbl", name: "Hubbl", description: "Connect Hubbl tools and data through its remote MCP server.", category: "Business", domain: "hubbl.com", mcp_url: "https://mcp.hubbl.com/mcp", auth_type: "oauth", docs_url: "https://hubbl.com/" },
  { id: "impactpilot", name: "ImpactPilot", description: "Connect ImpactPilot tools and data through its remote MCP server.", category: "Marketing", domain: "impactpilot.io", mcp_url: "https://mcp.impactpilot.io/mcp", auth_type: "oauth", docs_url: "https://impactpilot.io/" },
  { id: "inbox-zero", name: "Inbox Zero", description: "Connect Inbox Zero tools and data through its remote MCP server.", category: "Email", domain: "getinboxzero.com", mcp_url: "https://www.getinboxzero.com/mcp", auth_type: "oauth", docs_url: "https://getinboxzero.com/" },
  { id: "indexos", name: "IndexOS", description: "Connect IndexOS tools and data through its remote MCP server.", category: "AI/ML", domain: "indexos.com", mcp_url: "https://app.indexos.com/api/mcp", auth_type: "oauth", docs_url: "https://indexos.com/" },
  { id: "inly", name: "Inly", description: "Connect Inly tools and data through its remote MCP server.", category: "Business", domain: "inly.com", mcp_url: "https://api.inly.com/mcp", auth_type: "oauth", docs_url: "https://inly.com/" },
  { id: "goodtime", name: "GoodTime", description: "Connect GoodTime tools and data through its remote MCP server.", category: "Recruiting", domain: "goodtime.io", mcp_url: "https://mcp.service.goodtime.io/mcp", auth_type: "oauth", docs_url: "https://goodtime.io/" },
  { id: "everyn", name: "Everyn", description: "Connect Everyn tools and data through its remote MCP server.", category: "AI/ML", domain: "everyn.ai", mcp_url: "https://mcp.everyn.ai/mcp", auth_type: "oauth", docs_url: "https://everyn.ai/" },
  { id: "fieldy", name: "Fieldy", description: "Connect Fieldy tools and data through its remote MCP server.", category: "Operations", domain: "fieldy.ai", mcp_url: "https://api.fieldy.ai/mcp", auth_type: "oauth", docs_url: "https://fieldy.ai/" },
  { id: "fieldcamp", name: "FieldCamp", description: "Connect FieldCamp tools and data through its remote MCP server.", category: "Operations", domain: "fieldcamp.ai", mcp_url: "https://mcp.fieldcamp.ai/mcp", auth_type: "oauth", docs_url: "https://fieldcamp.ai/" },
  { id: "filmit", name: "Filmit", description: "Connect Filmit tools and data through its remote MCP server.", category: "Video", domain: "filmit.io", mcp_url: "https://mcp.filmit.io/mcp", auth_type: "oauth", docs_url: "https://filmit.io/" },
  { id: "fintrx", name: "FinTRX", description: "Connect FinTRX tools and data through its remote MCP server.", category: "Finance", domain: "fintrx.com", mcp_url: "https://aia.fintrx.com/mcp", auth_type: "oauth", docs_url: "https://fintrx.com/" },
  { id: "firezone", name: "Firezone", description: "Connect Firezone tools and data through its remote MCP server.", category: "Security", domain: "firezone.dev", mcp_url: "https://rest-api.firezone.dev/mcp", auth_type: "oauth", docs_url: "https://firezone.dev/" },
  { id: "forte-platforms", name: "Forte Platforms", description: "Connect Forte Platforms tools and data through its remote MCP server.", category: "Payments", domain: "forteplatforms.com", mcp_url: "https://mcp.forteplatforms.com/mcp", auth_type: "oauth", docs_url: "https://forteplatforms.com/" },
  { id: "hireotto-tagmanager", name: "HireOtto Tag Manager", description: "Connect HireOtto Tag Manager tools and data through its remote MCP server.", category: "Analytics", domain: "hireotto.com", mcp_url: "https://tagmanager.hireotto.com/mcp", auth_type: "oauth", docs_url: "https://hireotto.com/" },
  { id: "hireotto-ga4", name: "HireOtto Google Analytics", description: "Connect HireOtto Google Analytics tools and data through its remote MCP server.", category: "Analytics", domain: "hireotto.com", mcp_url: "https://ga4.hireotto.com/mcp", auth_type: "oauth", docs_url: "https://hireotto.com/" },
  { id: "inkspired", name: "Inkspired", description: "Connect Inkspired tools and data through its remote MCP server.", category: "Content", domain: "getinkspired.com", mcp_url: "https://getinkspired.com/mcp", auth_type: "oauth", docs_url: "https://getinkspired.com/" },
  { id: "insidertrades", name: "InsiderTrades", description: "Connect InsiderTrades tools and data through its remote MCP server.", category: "Finance", domain: "insidertrades.us", mcp_url: "https://api.insidertrades.us/mcp", auth_type: "oauth", docs_url: "https://insidertrades.us/" },
  { id: "agentcollect", name: "AgentCollect", description: "Connect AgentCollect tools and data through its remote MCP server.", category: "AI/ML", domain: "agentcollect.com", mcp_url: "https://mcp.agentcollect.com/public-mcp", auth_type: "oauth", docs_url: "https://agentcollect.com/" },
  { id: "agentisend", name: "Agentisend", description: "Connect Agentisend tools and data through its remote MCP server.", category: "Communication", domain: "agentisend.com", mcp_url: "https://api.agentisend.com/mcp", auth_type: "oauth", docs_url: "https://agentisend.com/" },
  { id: "ai-website-security", name: "AI Website Security", description: "Connect AI Website Security tools and data through its remote MCP server.", category: "Security", domain: "aiwebsitesecurity.com", mcp_url: "https://scan.aiwebsitesecurity.com/api/mcp", auth_type: "oauth", docs_url: "https://aiwebsitesecurity.com/" },
  { id: "anchor", name: "Anchor", description: "Connect Anchor tools and data through its remote MCP server.", category: "Business", domain: "anchor.cc", mcp_url: "https://mcp.anchor.cc/mcp", auth_type: "oauth", docs_url: "https://anchor.cc/" },
  { id: "anry", name: "Anry", description: "Connect Anry tools and data through its remote MCP server.", category: "AI/ML", domain: "anry.io", mcp_url: "https://mcp.anry.io/mcp", auth_type: "oauth", docs_url: "https://anry.io/" },
  { id: "beemdata", name: "BeemData", description: "Connect BeemData tools and data through its remote MCP server.", category: "Analytics", domain: "beemdata.com", mcp_url: "https://mcp.beemdata.com/mcp", auth_type: "oauth", docs_url: "https://beemdata.com/" },
  { id: "billybets", name: "BillyBets", description: "Connect BillyBets tools and data through its remote MCP server.", category: "Sports", domain: "billybets.ai", mcp_url: "https://mcp.billybets.ai/", auth_type: "oauth", docs_url: "https://billybets.ai/" },
  { id: "bingers", name: "Bingers", description: "Connect Bingers tools and data through its remote MCP server.", category: "Business", domain: "bingers.app", mcp_url: "https://api.bingers.app/mcp", auth_type: "oauth", docs_url: "https://bingers.app/" },
  { id: "bir", name: "BIR", description: "Connect BIR tools and data through its remote MCP server.", category: "Business", domain: "bir.ch", mcp_url: "https://mcp.bir.ch/mcp", auth_type: "oauth", docs_url: "https://bir.ch/" },
  { id: "botnotice", name: "Botnotice", description: "Connect Botnotice tools and data through its remote MCP server.", category: "Communication", domain: "botnotice.app", mcp_url: "https://botnotice.app/mcp", auth_type: "oauth", docs_url: "https://botnotice.app/" },
  { id: "botsona", name: "Botsona", description: "Connect Botsona tools and data through its remote MCP server.", category: "AI/ML", domain: "botsona.io", mcp_url: "https://app.botsona.io/mcp", auth_type: "oauth", docs_url: "https://botsona.io/" },
  { id: "bowlwise", name: "Bowlwise", description: "Connect Bowlwise tools and data through its remote MCP server.", category: "Business", domain: "bowlwise.app", mcp_url: "https://mcp.bowlwise.app/mcp", auth_type: "oauth", docs_url: "https://bowlwise.app/" },
  { id: "brandwise", name: "Brandwise", description: "Connect Brandwise tools and data through its remote MCP server.", category: "Marketing", domain: "brandwise.ai", mcp_url: "https://mcp.brandwise.ai/api/mcp", auth_type: "oauth", docs_url: "https://brandwise.ai/" },
  { id: "bridgeapp", name: "BridgeApp", description: "Connect BridgeApp tools and data through its remote MCP server.", category: "HR", domain: "bridgeapp.ai", mcp_url: "https://mcp.bridgeapp.ai/mcp", auth_type: "oauth", docs_url: "https://bridgeapp.ai/" },
  { id: "brika", name: "Brika", description: "Connect Brika tools and data through its remote MCP server.", category: "Business", domain: "brika.ai", mcp_url: "https://www.brika.ai/api/mcp", auth_type: "oauth", docs_url: "https://brika.ai/" },
  { id: "buzzsearch", name: "Buzzsearch", description: "Connect Buzzsearch tools and data through its remote MCP server.", category: "Marketing", domain: "buzzsearch.ai", mcp_url: "https://buzzsearch.ai/api/mcp", auth_type: "oauth", docs_url: "https://buzzsearch.ai/" },
  { id: "byq", name: "BYQ", description: "Connect BYQ tools and data through its remote MCP server.", category: "Business", domain: "byq.supply", mcp_url: "https://app.byq.supply/api/mcp", auth_type: "oauth", docs_url: "https://byq.supply/" },
  { id: "capable", name: "Capable", description: "Connect Capable tools and data through its remote MCP server.", category: "AI/ML", domain: "capable.so", mcp_url: "https://capable.so/api/mcp", auth_type: "oauth", docs_url: "https://capable.so/" },
  { id: "caretta", name: "Caretta", description: "Connect Caretta tools and data through its remote MCP server.", category: "Analytics", domain: "caretta.app", mcp_url: "https://gateway.caretta.app/mcp", auth_type: "oauth", docs_url: "https://caretta.app/" },
  { id: "carrick", name: "Carrick Tools", description: "Connect Carrick Tools tools and data through its remote MCP server.", category: "Developer Tools", domain: "carrick.tools", mcp_url: "https://api.carrick.tools/mcp", auth_type: "oauth", docs_url: "https://carrick.tools/" },
  { id: "charm", name: "Charm", description: "Connect Charm tools and data through its remote MCP server.", category: "Developer Tools", domain: "charm.ing", mcp_url: "https://charm.ing/mcp", auth_type: "oauth", docs_url: "https://charm.ing/" },
  { id: "chessigma", name: "Chessigma", description: "Connect Chessigma tools and data through its remote MCP server.", category: "Sports", domain: "chessigma.com", mcp_url: "https://www.chessigma.com/api/mcp", auth_type: "oauth", docs_url: "https://chessigma.com/" },
  { id: "chinafootnotes", name: "ChinaFootnotes", description: "Connect ChinaFootnotes tools and data through its remote MCP server.", category: "Research", domain: "chinafootnotes.com", mcp_url: "https://chinafootnotes.com/mcp", auth_type: "oauth", docs_url: "https://chinafootnotes.com/" },
  { id: "clawifi", name: "Clawifi", description: "Connect Clawifi tools and data through its remote MCP server.", category: "Developer Tools", domain: "clawifi.dev", mcp_url: "https://api.clawifi.dev/mcp", auth_type: "oauth", docs_url: "https://clawifi.dev/" },
  { id: "codemouse", name: "CodeMouse", description: "Connect CodeMouse tools and data through its remote MCP server.", category: "Developer Tools", domain: "codemouse.ai", mcp_url: "https://codemouse.ai/api/mcp", auth_type: "oauth", docs_url: "https://codemouse.ai/" },
  { id: "commslayer", name: "Commslayer", description: "Connect Commslayer tools and data through its remote MCP server.", category: "Communication", domain: "commslayer.com", mcp_url: "https://app.commslayer.com/api/v1/mcp", auth_type: "oauth", docs_url: "https://commslayer.com/" },
  { id: "connic", name: "Connic", description: "Connect Connic tools and data through its remote MCP server.", category: "Business", domain: "connic.co", mcp_url: "https://mcp.connic.co/mcp", auth_type: "oauth", docs_url: "https://connic.co/" },
  { id: "connectmachine", name: "ConnectMachine", description: "Connect ConnectMachine tools and data through its remote MCP server.", category: "Developer Tools", domain: "connectmachine.ai", mcp_url: "https://mcp.connectmachine.ai/mcp", auth_type: "oauth", docs_url: "https://connectmachine.ai/" },
  { id: "converly", name: "Converly", description: "Connect Converly tools and data through its remote MCP server.", category: "Marketing", domain: "converly.io", mcp_url: "https://app.converly.io/mcp", auth_type: "oauth", docs_url: "https://converly.io/" },
  { id: "coragents", name: "CorAgents", description: "Connect CorAgents tools and data through its remote MCP server.", category: "AI/ML", domain: "coragents.ai", mcp_url: "https://app.coragents.ai/mcp", auth_type: "oauth", docs_url: "https://coragents.ai/" },
  { id: "cora", name: "Cora", description: "Connect Cora tools and data through its remote MCP server.", category: "Business", domain: "cora.ai", mcp_url: "https://mcp.cora.ai/mcp", auth_type: "oauth", docs_url: "https://cora.ai/" },
  { id: "craaft", name: "Craaft", description: "Connect Craaft tools and data through its remote MCP server.", category: "AI/ML", domain: "craaft.io", mcp_url: "https://ai.craaft.io/mcp", auth_type: "oauth", docs_url: "https://craaft.io/" },
  { id: "crawlraven", name: "CrawlRaven", description: "Connect CrawlRaven tools and data through its remote MCP server.", category: "Marketing", domain: "crawlraven.com", mcp_url: "https://mcp.crawlraven.com/mcp", auth_type: "oauth", docs_url: "https://crawlraven.com/" },
  { id: "crazypos", name: "CrazyPOS", description: "Connect CrazyPOS tools and data through its remote MCP server.", category: "Business", domain: "crazypos.com", mcp_url: "https://mcp.crazypos.com/mcp", auth_type: "oauth", docs_url: "https://crazypos.com/" },
  { id: "cyberlibrary", name: "CyberLibrary", description: "Connect CyberLibrary tools and data through its remote MCP server.", category: "Security", domain: "cyberlibrary.com", mcp_url: "https://www.cyberlibrary.com/api/mcp", auth_type: "oauth", docs_url: "https://cyberlibrary.com/" },
  { id: "dingduff", name: "DingDuff", description: "Connect DingDuff tools and data through its remote MCP server.", category: "Business", domain: "dingduff.com", mcp_url: "https://app.dingduff.com/mcp", auth_type: "oauth", docs_url: "https://dingduff.com/" },
  { id: "display", name: "Display", description: "Connect Display tools and data through its remote MCP server.", category: "Developer Tools", domain: "display.dev", mcp_url: "https://api.display.dev/v1/mcp", auth_type: "oauth", docs_url: "https://display.dev/" },
  { id: "dock", name: "Dock", description: "Connect Dock tools and data through its remote MCP server.", category: "Business", domain: "dock.us", mcp_url: "https://api.dock.us/mcp", auth_type: "oauth", docs_url: "https://dock.us/" },
  { id: "docstash", name: "Docstash", description: "Connect Docstash tools and data through its remote MCP server.", category: "Productivity", domain: "docstash.ai", mcp_url: "https://mcp.docstash.ai/", auth_type: "oauth", docs_url: "https://docstash.ai/" },
  { id: "contextaco", name: "Contextaco", description: "Connect Contextaco tools and data through its remote MCP server.", category: "AI/ML", domain: "contextaco.com", mcp_url: "https://mcp.contextaco.com/", auth_type: "oauth", docs_url: "https://contextaco.com/" },
  { id: "datadiscourse", name: "DataDiscourse", description: "Connect DataDiscourse tools and data through its remote MCP server.", category: "Analytics", domain: "datadiscourse.ai", mcp_url: "https://mcp.datadiscourse.ai/mcp", auth_type: "oauth", docs_url: "https://datadiscourse.ai/" },
  { id: "datapinter", name: "DataPinter", description: "Connect DataPinter tools and data through its remote MCP server.", category: "Analytics", domain: "datapinter.com", mcp_url: "https://api.datapinter.com/mcp", auth_type: "oauth", docs_url: "https://datapinter.com/" },
  { id: "dataseries", name: "DataSeries", description: "Connect DataSeries tools and data through its remote MCP server.", category: "Analytics", domain: "dataseries.org", mcp_url: "https://dataseries.org/mcp", auth_type: "oauth", docs_url: "https://dataseries.org/" },
  { id: "davis-stirling", name: "Davis-Stirling", description: "Connect Davis-Stirling tools and data through its remote MCP server.", category: "Legal", domain: "davisstirling.org", mcp_url: "https://davisstirling.org/mcp", auth_type: "oauth", docs_url: "https://davisstirling.org/" },
  { id: "dechonet", name: "Dechonet", description: "Connect Dechonet tools and data through its remote MCP server.", category: "Developer Tools", domain: "dechonet.com", mcp_url: "https://dechonet.com/mcp?via=claude", auth_type: "oauth", docs_url: "https://dechonet.com/" },
  { id: "deley", name: "Deley", description: "Connect Deley tools and data through its remote MCP server.", category: "Business", domain: "deley.io", mcp_url: "https://mcp.deley.io/mcp", auth_type: "oauth", docs_url: "https://deley.io/" },
  { id: "destiny-atlas", name: "Destiny Atlas", description: "Connect Destiny Atlas tools and data through its remote MCP server.", category: "Research", domain: "destiny-atlas.com", mcp_url: "https://api.destiny-atlas.com/mcp", auth_type: "oauth", docs_url: "https://destiny-atlas.com/" },
  { id: "dforms", name: "DForms", description: "Connect DForms tools and data through its remote MCP server.", category: "Productivity", domain: "dforms.ai", mcp_url: "https://mcp.dforms.ai/mcp", auth_type: "oauth", docs_url: "https://dforms.ai/" },
  { id: "dgsl", name: "DGSL", description: "Connect DGSL tools and data through its remote MCP server.", category: "Business", domain: "dgsl.pt", mcp_url: "https://api.dgsl.pt/mcp", auth_type: "oauth", docs_url: "https://dgsl.pt/" },
  { id: "dottsign", name: "DottSign", description: "Connect DottSign tools and data through its remote MCP server.", category: "Productivity", domain: "dottsign.com", mcp_url: "https://mcp.dottsign.com/mcp", auth_type: "oauth", docs_url: "https://dottsign.com/" },
  { id: "embersites", name: "EmberSites", description: "Connect EmberSites tools and data through its remote MCP server.", category: "Developer Tools", domain: "embersites.app", mcp_url: "https://embersites.app/mcp", auth_type: "oauth", docs_url: "https://embersites.app/" },
  { id: "eatingbuddy", name: "EatingBuddy", description: "Connect EatingBuddy tools and data through its remote MCP server.", category: "Health & Fitness", domain: "eatingbuddy.app", mcp_url: "https://tools.eatingbuddy.app/mcp", auth_type: "oauth", docs_url: "https://eatingbuddy.app/" },
  { id: "duckify", name: "Duckify", description: "Connect Duckify tools and data through its remote MCP server.", category: "Developer Tools", domain: "duckify.app", mcp_url: "https://duckify.app/api/mcp", auth_type: "oauth", docs_url: "https://duckify.app/" },
  { id: "duesy", name: "Duesy", description: "Connect Duesy tools and data through its remote MCP server.", category: "Finance", domain: "duesy.me", mcp_url: "https://duesy.me/mcp", auth_type: "oauth", docs_url: "https://duesy.me/" },
  { id: "egantic", name: "Egantic", description: "Connect Egantic tools and data through its remote MCP server.", category: "AI/ML", domain: "egantic.ai", mcp_url: "https://egantic.ai/mcp", auth_type: "oauth", docs_url: "https://egantic.ai/" },
  { id: "eino", name: "Eino", description: "Connect Eino tools and data through its remote MCP server.", category: "AI/ML", domain: "eino.ai", mcp_url: "https://mcp.eino.ai/", auth_type: "oauth", docs_url: "https://eino.ai/" },
  { id: "enumera", name: "Enumera", description: "Connect Enumera tools and data through its remote MCP server.", category: "Analytics", domain: "enumera.es", mcp_url: "https://app.enumera.es/mcp", auth_type: "oauth", docs_url: "https://enumera.es/" },
  { id: "epicure", name: "Epicure", description: "Connect Epicure tools and data through its remote MCP server.", category: "Food & Beverage", domain: "kaikaku.ai", mcp_url: "https://epicure-mcp.kaikaku.ai/mcp", auth_type: "oauth", docs_url: "https://kaikaku.ai/" },
  { id: "eqolux", name: "Eqolux", description: "Connect Eqolux tools and data through its remote MCP server.", category: "Business", domain: "eqolux.com", mcp_url: "https://mcp.eqolux.com/mcp", auth_type: "oauth", docs_url: "https://eqolux.com/" },
  { id: "esim-now", name: "eSIM Now", description: "Connect eSIM Now tools and data through its remote MCP server.", category: "Travel", domain: "esim-now.com", mcp_url: "https://www.esim-now.com/mcp/claude", auth_type: "oauth", docs_url: "https://esim-now.com/" },
  { id: "escourtly", name: "Escourtly", description: "Connect Escourtly tools and data through its remote MCP server.", category: "Legal", domain: "escourtly.com", mcp_url: "https://escourtly.com/api/mcp", auth_type: "oauth", docs_url: "https://escourtly.com/" },
  { id: "essentio", name: "Essentio", description: "Connect Essentio tools and data through its remote MCP server.", category: "Business", domain: "essentio.pro", mcp_url: "https://mcp.essentio.pro/", auth_type: "oauth", docs_url: "https://essentio.pro/" },
  { id: "etropo", name: "Etropo", description: "Connect Etropo tools and data through its remote MCP server.", category: "Business", domain: "etropo.com", mcp_url: "https://app.etropo.com/api/mcp", auth_type: "oauth", docs_url: "https://etropo.com/" },
  { id: "evidence-studio", name: "Evidence Studio", description: "Connect Evidence Studio tools and data through its remote MCP server.", category: "Analytics", domain: "evidence.studio", mcp_url: "https://evidence.studio/api/mcp", auth_type: "oauth", docs_url: "https://evidence.studio/" },
  { id: "beexcellent", name: "BeExcellent", description: "Connect BeExcellent tools and data through its remote MCP server.", category: "Education", domain: "beexcellent.ai", mcp_url: "https://beexcellent.ai/api/mcp", auth_type: "oauth", docs_url: "https://beexcellent.ai/" },
  { id: "ausfuellpilot", name: "Ausfuellpilot", description: "Connect Ausfuellpilot tools and data through its remote MCP server.", category: "Productivity", domain: "ausfuellpilot.de", mcp_url: "https://api.ausfuellpilot.de/mcp", auth_type: "oauth", docs_url: "https://ausfuellpilot.de/" },
  { id: "fillo", name: "Fillo", description: "Connect Fillo tools and data through its remote MCP server.", category: "Business", domain: "fillo.so", mcp_url: "https://fillo.so/api/mcp", auth_type: "oauth", docs_url: "https://fillo.so/" },
  { id: "findenergyrates", name: "Find Energy Rates", description: "Connect Find Energy Rates tools and data through its remote MCP server.", category: "Utilities", domain: "findenergyrates.com", mcp_url: "https://findenergyrates.com/mcp/public", auth_type: "oauth", docs_url: "https://findenergyrates.com/" },
  { id: "finology", name: "Finology", description: "Connect Finology tools and data through its remote MCP server.", category: "Finance", domain: "finology.tech", mcp_url: "https://mcp.finology.tech/free", auth_type: "oauth", docs_url: "https://finology.tech/" },
  { id: "firehose", name: "Firehose", description: "Connect Firehose tools and data through its remote MCP server.", category: "AI/ML", domain: "firehose.ai", mcp_url: "https://app.firehose.ai/mcp", auth_type: "oauth", docs_url: "https://firehose.ai/" },
  { id: "fishfriender", name: "FishFriender", description: "Connect FishFriender tools and data through its remote MCP server.", category: "Other", domain: "fishfriender.com", mcp_url: "https://www.fishfriender.com/mcp", auth_type: "oauth", docs_url: "https://fishfriender.com/" },
  { id: "fitfileforge", name: "FitFileForge", description: "Connect FitFileForge tools and data through its remote MCP server.", category: "Health & Fitness", domain: "fitfileforge.com", mcp_url: "https://mcp.fitfileforge.com/mcp", auth_type: "oauth", docs_url: "https://fitfileforge.com/" },
  { id: "flashalpha", name: "FlashAlpha", description: "Connect FlashAlpha tools and data through its remote MCP server.", category: "Finance", domain: "flashalpha.com", mcp_url: "https://lab.flashalpha.com/mcp-oauth", auth_type: "oauth", docs_url: "https://flashalpha.com/" },
  { id: "fleek-deals", name: "Fleek", description: "Connect Fleek tools and data through its remote MCP server.", category: "Business", domain: "getfleek.app", mcp_url: "https://deals-mcp.getfleek.app/mcp", auth_type: "oauth", docs_url: "https://getfleek.app/" },
  { id: "fork", name: "Fork", description: "Connect Fork tools and data through its remote MCP server.", category: "Developer Tools", domain: "fork.site", mcp_url: "https://agent.fork.site/mcp/public", auth_type: "oauth", docs_url: "https://fork.site/" },
  { id: "formasty", name: "Formasty", description: "Connect Formasty tools and data through its remote MCP server.", category: "Productivity", domain: "formasty.com", mcp_url: "https://app.formasty.com/api/mcp", auth_type: "oauth", docs_url: "https://formasty.com/" },
  { id: "freehire", name: "FreeHire", description: "Connect FreeHire tools and data through its remote MCP server.", category: "Recruiting", domain: "freehire.me", mcp_url: "https://freehire.me/api/v1/mcp", auth_type: "oauth", docs_url: "https://freehire.me/" },
  { id: "fundfacts", name: "FundFacts", description: "Connect FundFacts tools and data through its remote MCP server.", category: "Finance", domain: "fundfactsapi.com", mcp_url: "https://fundfactsapi.com/api/mcp", auth_type: "oauth", docs_url: "https://fundfactsapi.com/" },
  { id: "seorecords", name: "SEORecords", description: "Connect SEORecords tools and data through its remote MCP server.", category: "Marketing", domain: "seorecords.com", mcp_url: "https://api.seorecords.com/mcp/geo", auth_type: "oauth", docs_url: "https://seorecords.com/" },
  { id: "nowgetitdone", name: "NowGetItDone", description: "Connect NowGetItDone tools and data through its remote MCP server.", category: "Productivity", domain: "nowgetitdone.com", mcp_url: "https://app.nowgetitdone.com/api/mcp", auth_type: "oauth", docs_url: "https://nowgetitdone.com/" },
  { id: "gilbert-assistant", name: "Gilbert Assistant", description: "Connect Gilbert Assistant tools and data through its remote MCP server.", category: "AI/ML", domain: "gilbert-assistant.ovh", mcp_url: "https://gilbert-assistant.ovh/api/mcp", auth_type: "oauth", docs_url: "https://gilbert-assistant.ovh/" },
  { id: "gimmetext", name: "GimmeText", description: "Connect GimmeText tools and data through its remote MCP server.", category: "Productivity", domain: "gimmetext.com", mcp_url: "https://gimmetext.com/api/mcp", auth_type: "oauth", docs_url: "https://gimmetext.com/" },
  { id: "giljo", name: "Giljo", description: "Connect Giljo tools and data through its remote MCP server.", category: "Business", domain: "giljo.ai", mcp_url: "https://app.giljo.ai/mcp", auth_type: "oauth", docs_url: "https://giljo.ai/" },
  { id: "gosendit", name: "GoSendIt", description: "Connect GoSendIt tools and data through its remote MCP server.", category: "Logistics", domain: "gosendit.co.uk", mcp_url: "https://gosendit.co.uk/mcp", auth_type: "oauth", docs_url: "https://gosendit.co.uk/" },
  { id: "program-integrity", name: "Program Integrity", description: "Connect Program Integrity tools and data through its remote MCP server.", category: "Security", domain: "programintegrity.org", mcp_url: "https://www.programintegrity.org/mcp", auth_type: "oauth", docs_url: "https://programintegrity.org/" },
  { id: "gov-peak", name: "GovPeak", description: "Connect GovPeak tools and data through its remote MCP server.", category: "Government", domain: "gov-peak.com", mcp_url: "https://gov-peak.com/mcp", auth_type: "oauth", docs_url: "https://gov-peak.com/" },
  { id: "feralui", name: "FeralUI", description: "Connect FeralUI tools and data through its remote MCP server.", category: "Design", domain: "feralui.dev", mcp_url: "https://feralui.dev/mcp?src=claude", auth_type: "oauth", docs_url: "https://feralui.dev/" },
  { id: "granter", name: "Granter", description: "Connect Granter tools and data through its remote MCP server.", category: "Finance", domain: "granter.biz", mcp_url: "https://agent-api.granter.biz/mcp", auth_type: "oauth", docs_url: "https://granter.biz/" },
  { id: "gro", name: "Gro", description: "Connect Gro tools and data through its remote MCP server.", category: "Business", domain: "usegro.co", mcp_url: "https://api.usegro.co/mcp", auth_type: "oauth", docs_url: "https://usegro.co/" },
  { id: "gridset", name: "Gridset", description: "Connect Gridset tools and data through its remote MCP server.", category: "Design", domain: "gridset.app", mcp_url: "https://www.gridset.app/api/mcp", auth_type: "oauth", docs_url: "https://gridset.app/" },
  { id: "gumnut", name: "Gumnut", description: "Connect Gumnut tools and data through its remote MCP server.", category: "AI/ML", domain: "gumnut.ai", mcp_url: "https://api.gumnut.ai/mcp", auth_type: "oauth", docs_url: "https://gumnut.ai/" },
  { id: "hamla", name: "Hamla", description: "Connect Hamla tools and data through its remote MCP server.", category: "Business", domain: "hamla.io", mcp_url: "https://app.hamla.io/mcp", auth_type: "oauth", docs_url: "https://hamla.io/" },
  { id: "hirly", name: "Hirly", description: "Connect Hirly tools and data through its remote MCP server.", category: "Recruiting", domain: "hirly.me", mcp_url: "https://mcp.hirly.me/mcp", auth_type: "oauth", docs_url: "https://hirly.me/" },
  { id: "hootlens", name: "Hootlens", description: "Connect Hootlens tools and data through its remote MCP server.", category: "Marketing", domain: "hootlens.com", mcp_url: "https://mcp.hootlens.com/mcp", auth_type: "oauth", docs_url: "https://hootlens.com/" },
  { id: "hubpost", name: "Hubpost", description: "Connect Hubpost tools and data through its remote MCP server.", category: "Marketing", domain: "hubpost.co", mcp_url: "https://mcp.hubpost.co/mcp", auth_type: "oauth", docs_url: "https://hubpost.co/" },
  { id: "inboxapp", name: "Inbox", description: "Connect Inbox tools and data through its remote MCP server.", category: "Email", domain: "inboxapp.com", mcp_url: "https://mcp.inboxapp.com/mcp", auth_type: "oauth", docs_url: "https://inboxapp.com/" },
  { id: "getinkspired", name: "Inkspired", description: "Connect Inkspired tools and data through its remote MCP server.", category: "Content", domain: "getinkspired.com", mcp_url: "https://getinkspired.com/mcp", auth_type: "oauth", docs_url: "https://getinkspired.com/" }
];
var CATALOG = BASE_CATALOG.map((p) => {
  const v = VERIFIED_ENDPOINTS[p.id];
  const merged = v ? { ...p, mcp_url: v.url, token_ok: !!v.token_ok } : p;
  return SIGNIN_REQUIRED.has(p.id) ? { ...merged, requires_signin: true } : merged;
});
function getProviderById(id) {
  return CATALOG.find((p) => p.id === id);
}
var CATEGORIES = [...new Set(CATALOG.map((p) => p.category))].sort();

// base44/shared/oauthApps.ts
async function getStoredApp(base44, key) {
  const page = await base44.asServiceRole.entities.OAuthApp.filter({ provider_id: key }, { limit: 1 });
  return page.items?.[0] || null;
}
function toClient(key, rec) {
  return {
    key,
    client_id: rec.client_id,
    client_secret: rec.client_secret || "",
    token_auth_method: rec.token_auth_method || pickTokenAuthMethod({}, !!rec.client_secret),
    source: rec.source
  };
}
async function resolveClient(base44, key, metadata) {
  const issuer = metadata.issuer || "";
  const stored = await getStoredApp(base44, key);
  if (stored) {
    const sameIssuer = !stored.issuer || stored.issuer === issuer;
    const sameRedirect = stored.source !== "dcr" || stored.redirect_uri === REDIRECT_URI;
    if (stored.source === "manual" || sameIssuer && sameRedirect) {
      return { client: toClient(key, stored), dcrError: "" };
    }
  }
  let dcrError = "";
  if (metadata.registration_endpoint) {
    try {
      const reg = await dynamicClientRegister(metadata.registration_endpoint, REDIRECT_URI, metadata, APP_URL);
      const rec = {
        provider_id: key,
        client_id: reg.client_id,
        client_secret: reg.client_secret || "",
        token_auth_method: reg.token_endpoint_auth_method,
        issuer,
        source: "dcr",
        redirect_uri: REDIRECT_URI,
        registered_at: (/* @__PURE__ */ new Date()).toISOString()
      };
      if (stored) await base44.asServiceRole.entities.OAuthApp.update(stored.id, rec);
      else await base44.asServiceRole.entities.OAuthApp.create(rec);
      return { client: toClient(key, rec), dcrError: "" };
    } catch (e) {
      dcrError = e.message;
      console.warn(`[oauthApps] DCR failed for ${key}:`, e.message);
    }
  }
  if (metadata.client_id_metadata_document_supported) {
    return {
      client: { key, client_id: CLIENT_METADATA_URL, client_secret: "", token_auth_method: "none", source: "cimd" },
      dcrError
    };
  }
  return { client: null, dcrError };
}
async function forgetDcrClient(base44, key) {
  if (!key) return;
  const stored = await getStoredApp(base44, key);
  if (stored?.source === "dcr") await base44.asServiceRole.entities.OAuthApp.delete(stored.id);
}
async function getAudit(base44, providerId) {
  const page = await base44.asServiceRole.entities.ProviderAudit.filter({ provider_id: providerId }, { limit: 1 });
  return page.items?.[0] || null;
}
async function markVerified(base44, providerId) {
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const audit = await getAudit(base44, providerId);
  if (audit) await base44.asServiceRole.entities.ProviderAudit.update(audit.id, { verified_at: now, last_error: "" });
  else await base44.asServiceRole.entities.ProviderAudit.create({ provider_id: providerId, verified_at: now, checked_at: now });
}
async function recordFailure(base44, providerId, message) {
  const audit = await getAudit(base44, providerId);
  if (audit) await base44.asServiceRole.entities.ProviderAudit.update(audit.id, { last_error: String(message).slice(0, 500) });
}

// base44/functions/mcpConnect/entry.ts
async function entry_default(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    await requireMfaForRequest(user.id, req);
    const { provider_id, provider_url, display_name, description, api_key, reset_oauth_registration } = await req.json();
    let provider = provider_id ? getProviderById(provider_id) : void 0;
    if (provider_id && !provider) return Response.json({ error: "Unknown provider" }, { status: 400 });
    if (provider && provider.id !== "github") {
      const supabaseUrl = Deno.env.get("SUPABASE_URL");
      const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
      if (!supabaseUrl || !serviceRoleKey) {
        return Response.json({ error: "Connector settings are temporarily unavailable." }, { status: 503 });
      }
      const adminDb = createAdminClient(supabaseUrl, serviceRoleKey, {
        auth: { persistSession: false, autoRefreshToken: false }
      });
      const { data: override, error: overrideError } = await adminDb.from("admin_connector_overrides").select("name,description,category,server_url,docs_url,setup_instructions,is_deleted").eq("provider_id", provider.id).maybeSingle();
      if (overrideError) {
        console.error("[mcpConnect] Unable to load platform connector settings:", overrideError);
        return Response.json({ error: "Connector settings are temporarily unavailable." }, { status: 503 });
      }
      if (override?.is_deleted) {
        return Response.json({ error: "This integration is currently unavailable." }, { status: 410 });
      }
      if (override) {
        let domain = provider.domain;
        try {
          if (override.server_url) domain = new URL(override.server_url).hostname;
        } catch {
        }
        provider = {
          ...provider,
          name: override.name || provider.name,
          description: override.description ?? provider.description,
          category: override.category || provider.category,
          mcp_url: override.server_url || null,
          docs_url: override.docs_url ?? provider.docs_url,
          setup_instructions: override.setup_instructions ?? provider.setup_instructions,
          domain
        };
      }
    }
    const serverUrl = String(provider ? provider.mcp_url || provider_url || "" : provider_url || "").trim();
    const name = provider?.name || display_name || "Custom connector";
    const docsUrl = provider?.docs_url || "";
    const instructions = provider?.setup_instructions || "";
    if (!serverUrl) {
      const isOAuth = provider?.auth_type === "oauth";
      return Response.json({
        setup_required: true,
        needs_server_url: true,
        auth_type: isOAuth ? "oauth" : "api_key",
        provider_name: name,
        docs_url: docsUrl,
        missing: isOAuth ? `${name} needs your workspace or site URL. The sign-in will happen automatically via OAuth.` : `${name} has no official remote MCP server, so you need your own MCP server URL plus a key.`,
        setup_instructions: instructions
      });
    }
    if (!isUrlSafe(serverUrl)) return Response.json({ error: "Invalid or unsafe server URL" }, { status: 400 });
    const saveConnection = async (authType, tools, cred) => {
      const connection = await base44.asServiceRole.entities.ConnectorConnection.create({
        user_id: user.id,
        provider_id: provider?.id || `custom_${Date.now()}`,
        provider_name: name,
        provider_url: serverUrl,
        description: provider?.description || description || "",
        favicon_url: provider ? faviconUrl(provider.domain) : "",
        category: provider?.category || "",
        status: "connected",
        auth_type: authType,
        tools,
        permission_mode: "ask",
        is_custom: !provider
      });
      if (cred) {
        await base44.asServiceRole.entities.ConnectorCredentials.create({ user_id: user.id, connection_id: connection.id, ...cred });
      }
      if (provider) await markVerified(base44, provider.id);
      return Response.json({ success: true, connection_id: connection.id, tools_discovered: tools.length });
    };
    if (api_key) {
      const key = String(api_key).trim();
      let tools;
      try {
        const init2 = await mcpInitialize(serverUrl, key);
        if (init2.needsAuth) {
          if (provider) await recordFailure(base44, provider.id, "A personal key was rejected by the server");
          return Response.json({ error: `${name} rejected this key. Check that it's valid and has the permissions its MCP server needs.` }, { status: 400 });
        }
        tools = await mcpListTools(serverUrl, key);
      } catch (e) {
        return Response.json({ error: `Couldn't connect to ${name}: ${e.message}` }, { status: 502 });
      }
      return await saveConnection("api_key", tools, { access_token: key, auth_header: `Bearer ${key}` });
    }
    if (provider?.id === "netlify") {
      return Response.json({ error: "Netlify integration has been retired. Connect a supported provider instead." }, { status: 410 });
    }
    let init;
    try {
      init = await mcpInitialize(serverUrl);
    } catch (e) {
      if (provider) await recordFailure(base44, provider.id, e.message);
      return Response.json({ error: `${name}'s MCP server didn't respond correctly: ${e.message}` }, { status: 502 });
    }
    if (!init.needsAuth && !provider?.requires_signin) {
      try {
        const tools = await mcpListTools(serverUrl, "");
        return await saveConnection("none", tools, null);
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
        setup_required: true,
        auth_type: "api_key",
        provider_name: name,
        docs_url: docsUrl,
        missing: `${name}'s MCP server requires a key but doesn't publish an OAuth sign-in, so it needs your personal API key or access token.`,
        setup_instructions: instructions
      });
    }
    const appKey = provider ? provider.id : `custom:${auth.issuer}`;
    let client = null;
    if (provider?.id === "github") {
      const ghClientId = secrets.get("GITHUB_CLIENT_ID");
      const ghClientSecret = secrets.get("GITHUB_CLIENT_SECRET");
      if (ghClientId && ghClientSecret) {
        client = {
          key: "github",
          client_id: ghClientId,
          client_secret: ghClientSecret,
          token_auth_method: pickTokenAuthMethod(auth.metadata, true),
          source: "manual"
        };
      }
    }
    if (reset_oauth_registration && provider?.id === "supabase") {
      if (user.role !== "admin") {
        return Response.json({ error: "Only an administrator can reset the shared Supabase OAuth registration." }, { status: 403 });
      }
      await forgetDcrClient(base44, appKey);
    }
    if (!client) {
      const resolved = await resolveClient(base44, appKey, auth.metadata);
      client = resolved.client;
    }
    if (client && provider?.id === "supabase" && client.source === "dcr") {
      const recognized = await isOAuthClientRecognized(
        auth.metadata,
        client.client_id,
        REDIRECT_URI,
        auth.scopes.join(" "),
        auth.resource || ""
      );
      if (!recognized) {
        console.warn("[mcpConnect] Supabase DCR client is stale; registering a fresh client.");
        await forgetDcrClient(base44, appKey);
        const refreshed = await resolveClient(base44, appKey, auth.metadata);
        client = refreshed.client;
      }
    }
    if (!client) {
      const why = auth.metadata.registration_endpoint ? "rejected automatic app registration" : "doesn't support automatic app registration";
      return Response.json({
        setup_required: true,
        app_registration: !!provider,
        is_admin: user.role === "admin",
        auth_type: provider?.token_ok ? "api_key" : "oauth_app",
        provider_name: name,
        docs_url: docsUrl,
        redirect_uri: REDIRECT_URI,
        scopes: auth.scopes,
        missing: `${name}'s sign-in server (${auth.issuer}) ${why}, so an OAuth app has to be registered once in ${name}'s developer portal${provider?.token_ok ? ". Until then you can connect with a personal access token" : ""}.`,
        setup_instructions: provider?.token_ok ? instructions : ""
      });
    }
    const metadata = {
      ...auth.metadata,
      _client: { token_endpoint_auth_method: client.token_auth_method, resource: auth.resource, app_key: client.key, source: client.source }
    };
    const codeVerifier = generateCodeVerifier();
    const codeChallenge = await generateCodeChallenge(codeVerifier);
    const state = generateState();
    await base44.asServiceRole.entities.OAuthSession.create({
      user_id: user.id,
      provider_id: provider?.id || `custom_${Date.now()}`,
      provider_url: serverUrl,
      display_name: name,
      description: provider?.description || description || "",
      favicon_url: provider ? faviconUrl(provider.domain) : "",
      category: provider?.category || "",
      state,
      code_verifier: codeVerifier,
      code_challenge: codeChallenge,
      auth_metadata: metadata,
      client_id: client.client_id,
      client_secret: client.client_secret,
      redirect_uri: REDIRECT_URI,
      status: "pending",
      expires_at: new Date(Date.now() + 10 * 60 * 1e3).toISOString()
    });
    const scope = init.scope || auth.scopes.join(" ");
    return Response.json({ authorization_url: buildAuthUrl(metadata, client.client_id, REDIRECT_URI, state, codeChallenge, scope) });
  } catch (error) {
    const accountError = accountAccessErrorResponse(error);
    if (accountError) return accountError;
    return Response.json({ error: error.message }, { status: 500 });
  }
}

// scripts/scripts/mcpConnect-runtime.ts
var CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS"
};
Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const response = await entry_default(req);
    if (!(response instanceof Response) || response.status === 101) return response;
    const headers = new Headers(response.headers);
    for (const [key, value] of Object.entries(CORS)) if (!headers.has(key)) headers.set(key, value);
    return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
  } catch (error) {
    console.error("[mcpConnect] Unhandled function error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" }
    });
  }
});
