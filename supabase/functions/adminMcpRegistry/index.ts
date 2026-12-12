import { createClient, type SupabaseClient } from "npm:@supabase/supabase-js@2.118.0";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Cache-Control": "no-store",
};

function response(body: unknown, status = 200) {
  return Response.json(body, { status, headers: CORS });
}

function getBearerToken(req: Request) {
  const match = /^Bearer\s+(\S+)$/i.exec(req.headers.get("Authorization") || "");
  return match?.[1] || "";
}

function validateServerUrl(value: unknown) {
  if (typeof value !== "string" || value.length > 2048) return null;
  try {
    const url = new URL(value.trim());
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password || url.hash) return null;
    if (url.hostname === "localhost" || url.hostname.endsWith(".localhost")) return null;
    const sensitiveQueryKey = /^(?:access_token|api_key|apikey|authorization|client_secret|key|password|secret|token)$/i;
    if ([...url.searchParams.keys()].some((key) => sensitiveQueryKey.test(key))) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function optionalHttpsUrl(value: unknown, field: string) {
  if (value == null || value === "") return "";
  if (typeof value !== "string" || value.length > 2048) throw validationError(`${field} must be a valid HTTPS URL.`);
  let url: URL;
  try { url = new URL(value); } catch { throw validationError(`${field} must be a valid HTTPS URL.`); }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password) {
    throw validationError(`${field} must be a valid HTTPS URL.`);
  }
  return url.toString();
}

function validationError(message: string) {
  return Object.assign(new Error(message), { status: 400 });
}

function cleanText(value: unknown, max: number, field: string, required = false) {
  const text = typeof value === "string" ? value.trim() : "";
  if (required && !text) throw validationError(`${field} is required.`);
  if (text.length > max) throw validationError(`${field} must be ${max} characters or fewer.`);
  return text;
}

function httpError(message: string, status: number) {
  return Object.assign(new Error(message), { status });
}

async function verifyActiveSessionAndMfa(authClient: SupabaseClient<any, "public", "public", any, any>, service: SupabaseClient<any, "public", "public", any, any>, userId: string, token: string) {
  let claimsData;
  let claimsError;
  try {
    const result = await authClient.auth.getClaims(token);
    claimsData = result.data;
    claimsError = result.error;
  } catch {
    throw httpError("Account security verification is temporarily unavailable.", 503);
  }
  const claims = claimsData?.claims;
  if (claimsError || !claims?.sub || claims.sub !== userId) {
    throw httpError("Unable to verify the current account session.", 401);
  }

  const email = typeof claims.email === "string" ? claims.email.trim() : "";
  const phone = typeof claims.phone === "string" ? claims.phone.trim() : "";
  const amr: unknown[] = Array.isArray(claims.amr) ? claims.amr : [];
  const methods = amr.flatMap((entry) => {
    if (!entry || typeof entry !== "object" || !("method" in entry)) return [];
    return typeof entry.method === "string" ? [entry.method] : [];
  });
  const allowedMethods = new Set(["otp", "email/signup", "totp", "email_change"]);
  const firstFactors = new Set(["otp", "email/signup", "email_change"]);
  if (!email || phone || !methods.length || methods.some((method) => !allowedMethods.has(method)) ||
      !methods.some((method) => firstFactors.has(method))) {
    throw httpError("Sign in using your email one-time code to continue.", 403);
  }

  let liveUserData;
  let liveUserError;
  try {
    const result = await service.auth.admin.getUserById(userId);
    liveUserData = result.data;
    liveUserError = result.error;
  } catch {
    throw httpError("Account status verification is temporarily unavailable.", 503);
  }
  if (liveUserError || !liveUserData?.user) {
    throw httpError("Account status verification is temporarily unavailable.", 503);
  }
  if (liveUserData.user.app_metadata?.deleted === true) {
    throw httpError("This account has been deleted.", 403);
  }
  if (liveUserData.user.app_metadata?.role === "banned") {
    throw httpError("This account has been disabled.", 403);
  }

  let factorsData;
  let factorsError;
  try {
    const result = await service.auth.admin.mfa.listFactors({ userId });
    factorsData = result.data;
    factorsError = result.error;
  } catch {
    throw httpError("Account security verification is temporarily unavailable.", 503);
  }
  if (factorsError || !Array.isArray(factorsData?.factors)) {
    throw httpError("Account security verification is temporarily unavailable.", 503);
  }
  const factors: unknown[] = factorsData.factors;
  const hasVerifiedTotp = factors.some((factor) =>
    !!factor && typeof factor === "object" && "factor_type" in factor &&
    "status" in factor && factor.factor_type === "totp" && factor.status === "verified"
  );
  if (hasVerifiedTotp && claims.aal !== "aal2") {
    throw httpError("Complete your authenticator verification before continuing.", 403);
  }
  return liveUserData.user;
}


function isPrivateIp(value: string): boolean {
  const ip = value.replace(/^\[|\]$/g, "").toLowerCase();
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(ip)) {
    const p = ip.split(".").map(Number);
    return p[0] === 0 || p[0] === 10 || p[0] === 127 ||
      (p[0] === 100 && p[1] >= 64 && p[1] <= 127) ||
      (p[0] === 169 && p[1] === 254) ||
      (p[0] === 172 && p[1] >= 16 && p[1] <= 31) ||
      (p[0] === 192 && p[1] === 168) ||
      (p[0] === 198 && (p[1] === 18 || p[1] === 19)) ||
      p[0] >= 224;
  }
  return ip === "::" || ip === "::1" || ip.startsWith("fc") ||
    ip.startsWith("fd") || ip.startsWith("fe8") || ip.startsWith("fe9") ||
    ip.startsWith("fea") || ip.startsWith("feb") ||
    ip.startsWith("::ffff:") && isPrivateIp(ip.slice(7));
}

async function resolvePublicHost(hostname: string) {
  const clean = hostname.replace(/^\[|\]$/g, "").toLowerCase();
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(clean) || clean.includes(":")) {
    if (isPrivateIp(clean)) throw new Error("Private or local MCP server addresses are not allowed.");
    return;
  }
  let addresses: string[] = [];
  try {
    const [a, aaaa] = await Promise.all([
      Deno.resolveDns(clean, "A").catch(() => []),
      Deno.resolveDns(clean, "AAAA").catch(() => []),
    ]);
    addresses = [...a, ...aaaa];
  } catch { /* use public DNS fallback below */ }
  if (!addresses.length) {
    const [a, aaaa] = await Promise.all([
      fetch(`https://dns.google/resolve?name=${encodeURIComponent(clean)}&type=A`, { signal: AbortSignal.timeout(4000) }).then((r) => r.json()).catch(() => null),
      fetch(`https://dns.google/resolve?name=${encodeURIComponent(clean)}&type=AAAA`, { signal: AbortSignal.timeout(4000) }).then((r) => r.json()).catch(() => null),
    ]);
    addresses = [
      ...(a?.Answer || []).filter((x: any) => x.type === 1).map((x: any) => x.data),
      ...(aaaa?.Answer || []).filter((x: any) => x.type === 28).map((x: any) => x.data),
    ];
  }
  if (!addresses.length) throw new Error("MCP server hostname could not be resolved.");
  if (addresses.some(isPrivateIp)) throw new Error("MCP server resolves to a private or reserved network address.");
}

async function safeMcpFetch(target: string, init: RequestInit) {
  let current = target;
  for (let hop = 0; hop < 4; hop++) {
    const parsed = new URL(current);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password ||
        parsed.hostname === "localhost" || parsed.hostname.endsWith(".localhost") ||
        parsed.hostname.endsWith(".local") || parsed.hostname.endsWith(".internal")) {
      throw new Error("MCP server URL is not publicly routable HTTPS.");
    }
    await resolvePublicHost(parsed.hostname);
    const response = await fetch(current, { ...init, redirect: "manual" });
    await resolvePublicHost(parsed.hostname).catch((error) => {
      response.body?.cancel().catch(() => {});
      throw error;
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      response.body?.cancel().catch(() => {});
      if (!location) throw new Error("MCP server returned an invalid redirect.");
      current = new URL(location, current).toString();
      continue;
    }
    return response;
  }
  throw new Error("MCP server returned too many redirects.");
}

async function readMcpJsonRpc(response: Response) {
  const contentType = response.headers.get("content-type") || "";
  if (contentType.includes("text/event-stream")) {
    const reader = response.body?.getReader();
    if (!reader) throw new Error("MCP server returned an empty response.");
    const decoder = new TextDecoder();
    let buffer = "";
    let total = "";
    try {
      while (total.length < 1024 * 1024) {
        const { value, done } = await reader.read();
        if (value) total += decoder.decode(value, { stream: true });
        if (done) break;
        const lines = total.split("\n");
        for (const line of lines) {
          if (line.startsWith("data:")) {
            const payload = line.slice(5).trim();
            if (payload) {
              try {
                const parsed = JSON.parse(payload);
                if (parsed && (parsed.result || parsed.error)) return parsed;
              } catch { /* wait for next event */ }
            }
          }
        }
        if (total.length > 1024 * 1024) break;
      }
    } finally { reader.cancel().catch(() => {}); }
    throw new Error("MCP server did not return a JSON-RPC result.");
  }
  const text = await response.text();
  if (text.length > 1024 * 1024) throw new Error("MCP response exceeded the allowed size.");
  return JSON.parse(text);
}

async function readTextLimited(response: Response, maxBytes: number) {
  const reader = response.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let text = "";
  try {
    while (text.length < maxBytes) {
      const { value, done } = await reader.read();
      if (value) text += decoder.decode(value, { stream: true });
      if (done) break;
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  return text.slice(0, maxBytes);
}

function getBaseDomain(hostname: string) {
  const host = hostname.toLowerCase().replace(/^www\./, "");
  if (host.includes(":") || /^\d{1,3}(?:\.\d{1,3}){3}$/.test(host)) return host;
  const parts = host.split(".").filter(Boolean);
  if (parts.length <= 2) return host;
  const compoundSuffixes = new Set(["co.uk", "org.uk", "ac.uk", "com.au", "net.au", "org.au", "co.nz", "com.br", "com.mx", "co.jp", "co.in", "com.sg", "com.tr", "com.cn", "com.hk", "com.tw", "com.my", "co.za"]);
  const suffix = parts.slice(-2).join(".");
  return parts.slice(compoundSuffixes.has(suffix) ? -3 : -2).join(".");
}

async function discoverFaviconUrl(serverUrl: string) {
  const baseDomain = getBaseDomain(new URL(serverUrl).hostname);
  const origin = `https://${baseDomain}`;
  const fallback = `https://www.google.com/s2/favicons?domain=${encodeURIComponent(baseDomain)}&sz=64`;
  const candidates = new Set<string>([
    new URL("/favicon.ico", origin).toString(),
    new URL("/favicon.png", origin).toString(),
    new URL("/apple-touch-icon.png", origin).toString(),
  ]);

  try {
    const page = await safeMcpFetch(new URL("/", origin).toString(), {
      method: "GET",
      headers: { Accept: "text/html,application/xhtml+xml" },
      signal: AbortSignal.timeout(5000),
    });
    const type = page.headers.get("content-type") || "";
    if (page.ok && type.includes("text/html")) {
      const html = await readTextLimited(page, 256 * 1024);
      const tags = html.match(/<link\b[^>]*>/gi) || [];
      for (const tag of tags) {
        const rel = /\brel\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1] || "";
        if (!/(^|\s)(icon|shortcut icon|apple-touch-icon|mask-icon)(\s|$)/i.test(rel)) continue;
        const href = /\bhref\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
        if (!href) continue;
        try {
          const candidate = new URL(href, origin).toString();
          if (candidate.startsWith("https://")) candidates.add(candidate);
        } catch { /* ignore malformed icon links */ }
      }
    } else {
      page.body?.cancel().catch(() => {});
    }
  } catch { /* MCP hosts often do not serve a website at their root */ }

  for (const candidate of candidates) {
    try {
      const icon = await safeMcpFetch(candidate, {
        method: "GET",
        headers: { Accept: "image/*", Range: "bytes=0-0" },
        signal: AbortSignal.timeout(4000),
      });
      const contentType = icon.headers.get("content-type") || "";
      const valid = icon.ok && contentType.toLowerCase().startsWith("image/");
      icon.body?.cancel().catch(() => {});
      if (valid) return candidate;
    } catch { /* try the next public icon candidate */ }
  }
  return fallback;
}

async function inspectMcpServer(serverUrl: string) {
  const faviconPromise = discoverFaviconUrl(serverUrl);
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Accept": "application/json, text/event-stream",
  };
  const initResponse = await safeMcpFetch(serverUrl, {
    method: "POST", headers,
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "initialize",
      params: {
        protocolVersion: "2025-03-26",
        capabilities: {},
        clientInfo: { name: "HUDBY Admin Registry", version: "1.0.0" },
      },
    }),
    signal: AbortSignal.timeout(12000),
  });
  if (initResponse.status === 401 || initResponse.status === 403) {
    initResponse.body?.cancel().catch(() => {});
    return { favicon_url: await faviconPromise, needs_auth: true, server_info: {}, instructions: "", capabilities: {}, tools: [] };
  }
  if (!initResponse.ok) {
    initResponse.body?.cancel().catch(() => {});
    throw new Error(`MCP initialize failed with HTTP ${initResponse.status}.`);
  }
  const init = await readMcpJsonRpc(initResponse);
  if (init?.error || !init?.result) throw new Error("The endpoint did not return valid MCP server information.");
  const result = init.result;
  const sessionId = initResponse.headers.get("mcp-session-id");
  if (sessionId) headers["Mcp-Session-Id"] = sessionId;
  if (result.protocolVersion) headers["MCP-Protocol-Version"] = result.protocolVersion;

  await safeMcpFetch(serverUrl, {
    method: "POST", headers,
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
    signal: AbortSignal.timeout(8000),
  }).then((r) => { r.body?.cancel().catch(() => {}); }).catch(() => {});

  let tools: any[] = [];
  let toolsError = "";
  try {
    const toolResponse = await safeMcpFetch(serverUrl, {
      method: "POST", headers,
      body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
      signal: AbortSignal.timeout(12000),
    });
    if (!toolResponse.ok) {
      toolResponse.body?.cancel().catch(() => {});
      toolsError = `tools/list returned HTTP ${toolResponse.status}`;
    } else {
      const toolResult = await readMcpJsonRpc(toolResponse);
      if (toolResult?.error) toolsError = String(toolResult.error.message || "Tool discovery failed").slice(0, 300);
      else if (Array.isArray(toolResult?.result?.tools)) {
        tools = toolResult.result.tools.slice(0, 100).map((tool: any) => ({
          name: String(tool?.name || "").slice(0, 120),
          description: String(tool?.description || "").slice(0, 500),
        })).filter((tool: any) => tool.name);
      }
    }
  } catch (error) { toolsError = error instanceof Error ? error.message.slice(0, 300) : "Tool discovery failed."; }

  return {
    favicon_url: await faviconPromise,
    needs_auth: false,
    server_info: {
      name: String(result.serverInfo?.name || "").slice(0, 120),
      version: String(result.serverInfo?.version || "").slice(0, 80),
      protocol_version: String(result.protocolVersion || "").slice(0, 80),
      instructions: String(result.instructions || "").slice(0, 1000),
    },
    instructions: String(result.instructions || "").slice(0, 1000),
    capabilities: result.capabilities && typeof result.capabilities === "object" ? result.capabilities : {},
    tools,
    tools_error: toolsError,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return response({ error: "Method not allowed." }, 405);

  try {
    const token = getBearerToken(req);
    if (!token) return response({ error: "Authentication required." }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !anonKey || !serviceKey) return response({ error: "MCP registry is temporarily unavailable." }, 503);

    const authClient = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await authClient.auth.getUser(token);
    if (authError || !authData?.user) return response({ error: "Unauthorized." }, 401);

    const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const liveUser = await verifyActiveSessionAndMfa(authClient, service, authData.user.id, token);
    const isAdmin = liveUser.app_metadata?.role === "admin";
    const body = await req.json().catch(() => ({}));
    const action = typeof body.action === "string" ? body.action : "list";
    const table = service.from("admin_mcp_servers");

    if (action === "list") {
      let query = table.select("id,name,description,category,server_url,docs_url,setup_instructions,is_active,favicon_url,server_info,discovered_tools,inspected_at,created_at,updated_at").order("name", { ascending: true });
      if (!isAdmin || body.include_inactive !== true) query = query.eq("is_active", true);
      const { data, error } = await query;
      if (error) throw error;
      let overridesQuery = service.from("admin_connector_overrides")
        .select("provider_id,name,description,category,server_url,docs_url,setup_instructions,is_deleted");
      if (!isAdmin) overridesQuery = overridesQuery.eq("is_deleted", false);
      const { data: overrides, error: overridesError } = await overridesQuery.order("provider_id", { ascending: true });
      if (overridesError) throw overridesError;
      return response({ success: true, servers: data || [], builtin_overrides: overrides || [] });
    }

    if (!isAdmin) return response({ error: "Administrator access required." }, 403);

    if (action === "update_builtin" || action === "delete_builtin") {
      const provider_id = typeof body.provider_id === "string" ? body.provider_id.trim() : "";
      if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(provider_id)) {
        return response({ error: "A valid built-in connector ID is required." }, 400);
      }
      if (provider_id.toLowerCase() === "github") {
        return response({ error: "GitHub is permanently protected and cannot be modified or deleted." }, 403);
      }

      const overridesTable = service.from("admin_connector_overrides");
      if (action === "delete_builtin") {
        const { data, error } = await overridesTable.upsert({
          provider_id,
          name: cleanText(body.name, 100, "Name", true),
          description: cleanText(body.description, 500, "Description"),
          category: cleanText(body.category || "Other", 60, "Category", true),
          server_url: body.server_url === "" ? "" : (validateServerUrl(body.server_url) || (() => { throw validationError("Enter a valid HTTPS MCP server URL, or leave it blank."); })()),
          docs_url: optionalHttpsUrl(body.docs_url, "Documentation URL"),
          setup_instructions: cleanText(body.setup_instructions, 2000, "Setup instructions"),
          is_deleted: true,
          updated_by: authData.user.id,
          updated_at: new Date().toISOString(),
        }, { onConflict: "provider_id" }).select("provider_id,is_deleted").single();
        if (error) throw error;
        await service.from("audit_logs").insert({
          severity: "warning", category: "admin", action: "connector.builtin_deleted",
          description: `Administrator removed built-in connector: ${provider_id}`,
          target_type: "platform_connector", target_id: provider_id, actor_id: authData.user.id,
        });
        return response({ success: true, override: data });
      }

      const name = cleanText(body.name, 100, "Name", true);
      const description = cleanText(body.description, 500, "Description");
      const category = cleanText(body.category || "Other", 60, "Category", true);
      const server_url = body.server_url === "" ? "" : validateServerUrl(body.server_url);
      if (body.server_url !== "" && !server_url) return response({ error: "Enter a valid HTTPS MCP server URL, or leave it blank." }, 400);
      const docs_url = optionalHttpsUrl(body.docs_url, "Documentation URL");
      const setup_instructions = cleanText(body.setup_instructions, 2000, "Setup instructions");
      const is_deleted = body.is_deleted === true;
      const { data, error } = await overridesTable.upsert({
        provider_id, name, description, category, server_url: server_url || "",
        docs_url, setup_instructions, is_deleted,
        updated_by: authData.user.id, updated_at: new Date().toISOString(),
      }, { onConflict: "provider_id" }).select("provider_id,name,description,category,server_url,docs_url,setup_instructions,is_deleted").single();
      if (error) throw error;
      await service.from("audit_logs").insert({
        severity: "info", category: "admin", action: is_deleted ? "connector.builtin_restored" : "connector.builtin_updated",
        description: `Administrator ${is_deleted ? "removed" : "updated"} built-in connector: ${provider_id}`,
        target_type: "platform_connector", target_id: provider_id, actor_id: authData.user.id,
        metadata: { server_url },
      });
      return response({ success: true, override: data });
    }

    if (action === "inspect") {
      if (!isAdmin) return response({ error: "Administrator access required." }, 403);
      const id = typeof body.id === "string" ? body.id : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return response({ error: "A valid MCP server ID is required." }, 400);
      const { data: existing, error: lookupError } = await table.select("id,server_url").eq("id", id).maybeSingle();
      if (lookupError) throw lookupError;
      if (!existing) return response({ error: "MCP server not found." }, 404);
      const inspected = await inspectMcpServer(existing.server_url);
      const updated = {
        favicon_url: inspected.favicon_url,
        server_info: { ...inspected.server_info, needs_auth: inspected.needs_auth, tools_error: inspected.tools_error || "" },
        discovered_tools: inspected.tools,
        inspected_at: new Date().toISOString(),
        updated_by: authData.user.id,
        updated_at: new Date().toISOString(),
      };
      const { data, error } = await table.update(updated).eq("id", id)
        .select("id,name,server_url,favicon_url,server_info,discovered_tools,inspected_at").single();
      if (error) throw error;
      return response({ success: true, inspection: { ...inspected, ...data } });
    }

    if (action === "create" || action === "update") {
      const name = cleanText(body.name, 100, "Name", true);
      const description = cleanText(body.description, 500, "Description");
      const category = cleanText(body.category || "Other", 60, "Category", true);
      const server_url = validateServerUrl(body.server_url);
      if (!server_url) return response({ error: "Enter a valid HTTPS MCP server URL." }, 400);
      const docs_url = optionalHttpsUrl(body.docs_url, "Documentation URL");
      const setup_instructions = cleanText(body.setup_instructions, 2000, "Setup instructions");
      const is_active = body.is_active !== false;
      let discovery: {
        favicon_url: string;
        server_info: Record<string, unknown>;
        discovered_tools: Array<{ name: string; description: string }>;
        inspected_at: string;
      } = {
        favicon_url: `https://www.google.com/s2/favicons?domain=${encodeURIComponent(new URL(server_url).hostname)}&sz=64`,
        server_info: {}, discovered_tools: [], inspected_at: new Date().toISOString(),
      };
      try {
        const inspected = await inspectMcpServer(server_url);
        discovery = {
          favicon_url: inspected.favicon_url,
          server_info: { ...inspected.server_info, needs_auth: inspected.needs_auth, tools_error: inspected.tools_error || "" },
          discovered_tools: inspected.tools,
          inspected_at: new Date().toISOString(),
        };
      } catch (inspectError) {
        console.warn("[adminMcpRegistry] MCP metadata inspection failed:", inspectError);
      }
      const values = {
        name, description, category, server_url, docs_url, setup_instructions,
        ...discovery,
        is_active, updated_by: authData.user.id, updated_at: new Date().toISOString(),
      };

      if (action === "create") {
        const { data, error } = await table.insert({ ...values, created_by: authData.user.id }).select("id,name,description,category,server_url,docs_url,setup_instructions,is_active,favicon_url,server_info,discovered_tools,inspected_at,created_at,updated_at").single();
        if (error) {
          if (error.code === "23505") return response({ error: "That MCP server URL is already registered." }, 409);
          throw error;
        }
        await service.from("audit_logs").insert({
          severity: "info", category: "admin", action: "mcp.server_created",
          description: `Administrator added MCP server: ${name}`,
          target_type: "admin_mcp_server", target_id: data.id, actor_id: authData.user.id,
          metadata: { server_url },
        });
        return response({ success: true, server: data });
      }

      const id = typeof body.id === "string" ? body.id : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return response({ error: "A valid MCP server ID is required." }, 400);
      const { data, error } = await table.update(values).eq("id", id).select("id,name,description,category,server_url,docs_url,setup_instructions,is_active,favicon_url,server_info,discovered_tools,inspected_at,created_at,updated_at").maybeSingle();
      if (error) throw error;
      if (!data) return response({ error: "MCP server not found." }, 404);
      await service.from("audit_logs").insert({
        severity: "info", category: "admin", action: "mcp.server_updated",
        description: `Administrator updated MCP server: ${name}`,
        target_type: "admin_mcp_server", target_id: data.id, actor_id: authData.user.id,
        metadata: { server_url },
      });
      return response({ success: true, server: data });
    }

    if (action === "delete") {
      const id = typeof body.id === "string" ? body.id : "";
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return response({ error: "A valid MCP server ID is required." }, 400);
      const { data, error } = await table.delete().eq("id", id).select("id,name,server_url").maybeSingle();
      if (error) throw error;
      if (!data) return response({ error: "MCP server not found." }, 404);
      await service.from("audit_logs").insert({
        severity: "warning", category: "admin", action: "mcp.server_deleted",
        description: `Administrator deleted MCP server: ${data.name}`,
        target_type: "admin_mcp_server", target_id: data.id, actor_id: authData.user.id,
        metadata: { server_url: data.server_url },
      });
      return response({ success: true });
    }

    return response({ error: "Unknown MCP registry action." }, 400);
  } catch (error) {
    const candidateStatus = error && typeof error === "object" && "status" in error
      ? Number(error.status) : 0;
    const status = [400, 401, 403, 503].includes(candidateStatus) ? candidateStatus : 500;
    if (status === 500) console.error("[adminMcpRegistry] Request failed:", error);
    return response({ error: error instanceof Error ? error.message : "MCP registry request failed." }, status);
  }
});
