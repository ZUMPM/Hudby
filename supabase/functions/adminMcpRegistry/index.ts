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
      let query = table.select("id,name,description,category,server_url,docs_url,setup_instructions,is_active,created_at,updated_at").order("name", { ascending: true });
      if (!isAdmin || body.include_inactive !== true) query = query.eq("is_active", true);
      const { data, error } = await query;
      if (error) throw error;
      return response({ success: true, servers: data || [] });
    }

    if (!isAdmin) return response({ error: "Administrator access required." }, 403);

    if (action === "create" || action === "update") {
      const name = cleanText(body.name, 100, "Name", true);
      const description = cleanText(body.description, 500, "Description");
      const category = cleanText(body.category || "Other", 60, "Category", true);
      const server_url = validateServerUrl(body.server_url);
      if (!server_url) return response({ error: "Enter a valid HTTPS MCP server URL." }, 400);
      const docs_url = optionalHttpsUrl(body.docs_url, "Documentation URL");
      const setup_instructions = cleanText(body.setup_instructions, 2000, "Setup instructions");
      const is_active = body.is_active !== false;
      const values = {
        name, description, category, server_url, docs_url, setup_instructions,
        is_active, updated_by: authData.user.id, updated_at: new Date().toISOString(),
      };

      if (action === "create") {
        const { data, error } = await table.insert({ ...values, created_by: authData.user.id }).select("id,name,description,category,server_url,docs_url,setup_instructions,is_active,created_at,updated_at").single();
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
      const { data, error } = await table.update(values).eq("id", id).select("id,name,description,category,server_url,docs_url,setup_instructions,is_active,created_at,updated_at").maybeSingle();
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
