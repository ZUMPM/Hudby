import { createClient } from "npm:@supabase/supabase-js@2.118.0";
import { accountAccessErrorResponse, requireMfaForRequest } from "../../../base44/shared/mfa.ts";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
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
    if (url.protocol !== "https:" || !url.hostname || url.username || url.password) return null;
    if (url.hostname === "localhost" || url.hostname.endsWith(".localhost")) return null;
    return url.toString();
  } catch {
    return null;
  }
}

function optionalHttpsUrl(value: unknown, field: string) {
  if (value == null || value === "") return "";
  if (typeof value !== "string" || value.length > 2048) throw new Error(`${field} must be a valid HTTPS URL.`);
  let url: URL;
  try { url = new URL(value); } catch { throw validationError(`${field} must be a valid HTTPS URL.`); }
  if (url.protocol !== "https:" || !url.hostname || url.username || url.password) {
    throw validationError(`${field} must be a valid HTTPS URL.`);
  }
  return url.toString();
}

function validationError(message: string) {
  const error = new Error(message) as Error & { status?: number };
  error.status = 400;
  return error;
}

function cleanText(value: unknown, max: number, field: string, required = false) {
  const text = typeof value === "string" ? value.trim() : "";
  if (required && !text) throw validationError(`${field} is required.`);
  if (text.length > max) throw validationError(`${field} must be ${max} characters or fewer.`);
  return text;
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

    await requireMfaForRequest(authData.user.id, req);

    const service = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: liveUser, error: liveUserError } = await service.auth.admin.getUserById(authData.user.id);
    if (liveUserError || !liveUser?.user) return response({ error: "Unable to verify account permissions." }, 503);
    if (liveUser.user.app_metadata?.deleted === true || liveUser.user.app_metadata?.role === "banned") {
      return response({ error: "This account is disabled." }, 403);
    }

    const isAdmin = liveUser.user.app_metadata?.role === "admin";
    const body = await req.json().catch(() => ({}));
    const action = typeof body.action === "string" ? body.action : "list";
    const table = service.from("admin_mcp_servers");

    if (action === "list") {
      let query = table.select("id,name,description,category,server_url,docs_url,setup_instructions,is_active,created_at,updated_at").order("name", { ascending: true });
      if (!isAdmin) query = query.eq("is_active", true);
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
      if (!/^[0-9a-f-]{36}$/i.test(id)) return response({ error: "A valid MCP server ID is required." }, 400);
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
    const accountError = accountAccessErrorResponse(error);
    if (accountError) {
      const headers = new Headers(accountError.headers);
      for (const [key, value] of Object.entries(CORS)) headers.set(key, value);
      return new Response(accountError.body, { status: accountError.status, headers });
    }
    const status = error && typeof error === "object" && "status" in error && error.status === 400 ? 400 : 500;
    if (status === 500) console.error("[adminMcpRegistry] Request failed:", error);
    return response({ error: error instanceof Error ? error.message : "MCP registry request failed." }, status);
  }
});
