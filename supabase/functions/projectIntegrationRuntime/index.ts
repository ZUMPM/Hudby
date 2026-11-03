import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";
import { isUrlSafe, mcpCallTool, refreshAccessToken } from "./mcpClient.ts";
import {
  isAllowedProjectOrigin,
  normalizeAirtableFormReference,
  normalizeAirtableFormSchema,
  parseMcpToolJson,
  resolveAirtablePageId,
  validateAirtableFormFields,
} from "./runtime.ts";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const admin = createClient(SUPABASE_URL, SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});
const rateLimits = new Map<string, { count: number; resetAt: number }>();
const MAX_BODY_BYTES = 16_000;

class RuntimeHttpError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function response(
  body: Record<string, unknown>,
  status: number,
  origin?: string | null,
): Response {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  if (origin) {
    headers["Access-Control-Allow-Origin"] = origin;
    headers["Access-Control-Allow-Methods"] = "POST, OPTIONS";
    headers["Access-Control-Allow-Headers"] =
      "content-type, apikey, authorization, x-client-info, x-hudby-project-id";
    headers["Access-Control-Max-Age"] = "600";
  }
  return new Response(status === 204 ? null : JSON.stringify(body), {
    status,
    headers,
  });
}

function safeErrorMessage(error: unknown): string {
  return String(
    (error as any)?.message || error || "Integration request failed",
  )
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(
      /(access_token|refresh_token|client_secret|api[_-]?key|password|secret)\s*[:=]\s*\S+/gi,
      "$1=[redacted]",
    )
    .slice(0, 320);
}

async function loadProject(projectId: string): Promise<any | null> {
  const { data, error } = await admin
    .from("code_projects")
    .select(
      "id,created_by_id,active_connectors,integration_config,deployment_url,site_name",
    )
    .eq("id", projectId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

function checkRateLimit(projectId: string, request: Request): boolean {
  const ip = request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown";
  const key = projectId + ":" + ip;
  const now = Date.now();
  const existing = rateLimits.get(key);
  if (!existing || existing.resetAt <= now) {
    rateLimits.set(key, { count: 1, resetAt: now + 60_000 });
    return true;
  }
  existing.count += 1;
  return existing.count <= 12;
}

async function getAirtableConnection(
  project: any,
): Promise<{ connection: any; config: any; authHeader: string }> {
  const ownerId = String(project.created_by_id || "");
  if (!ownerId) throw new Error("This app has no saved project owner.");
  const activeIds = Array.isArray(project.active_connectors)
    ? project.active_connectors.filter((id: unknown) => typeof id === "string")
    : [];
  if (!activeIds.length) {
    throw new Error("Airtable is not attached to this app.");
  }
  const { data: connections, error: connectionError } = await admin
    .from("connector_connections")
    .select("id,provider_id,provider_url,provider_name,status,user_id")
    .in("id", activeIds)
    .eq("user_id", ownerId)
    .eq("provider_id", "airtable")
    .eq("status", "connected")
    .limit(5);
  if (connectionError) throw connectionError;
  const connection = connections?.[0];
  if (!connection) {
    throw new Error(
      "Airtable is not connected to this app. Reconnect it in Project Integrations.",
    );
  }
  const integrationConfig =
    project.integration_config && typeof project.integration_config === "object"
      ? project.integration_config
      : {};
  const config = integrationConfig[connection.id] || {};
  if (config.resource_status !== "ready") {
    throw new Error(
      "The app's Airtable base is not ready. Retry automatic setup in Project Integrations.",
    );
  }
  const baseId = String(config.resource_id || config.resource_reference || "");
  if (!/^app[A-Za-z0-9]{14}$/.test(baseId)) {
    throw new Error(
      "The app's Airtable base reference is invalid. Retry automatic setup.",
    );
  }

  const { data: credentials, error: credentialError } = await admin
    .from("connector_credentialses")
    .select(
      "id,access_token,refresh_token,token_expires_at,auth_metadata,client_id,client_secret,auth_header",
    )
    .eq("connection_id", connection.id)
    .eq("user_id", ownerId)
    .limit(1);
  if (credentialError) throw credentialError;
  const credential = credentials?.[0];
  if (!credential) {
    throw new Error(
      "Airtable authorization is missing. Reconnect Airtable in Project Integrations.",
    );
  }

  let accessToken = String(credential.access_token || "");
  let authHeader = String(credential.auth_header || "");
  const expiry = Date.parse(String(credential.token_expires_at || ""));
  if (
    credential.refresh_token &&
    (!Number.isFinite(expiry) || expiry - Date.now() < 5 * 60_000)
  ) {
    try {
      const refreshed = await refreshAccessToken(
        credential.auth_metadata,
        String(credential.refresh_token),
        String(credential.client_id || ""),
        credential.client_secret ? String(credential.client_secret) : undefined,
      );
      accessToken = String(refreshed.access_token || "");
      if (accessToken) {
        authHeader = "Bearer " + accessToken;
        const expiresAt = refreshed.expires_in
          ? new Date(Date.now() + Number(refreshed.expires_in) * 1000)
            .toISOString()
          : credential.token_expires_at || null;
        await admin.from("connector_credentialses").update({
          access_token: accessToken,
          refresh_token: refreshed.refresh_token || credential.refresh_token,
          token_expires_at: expiresAt,
          auth_header: authHeader,
        }).eq("id", credential.id);
      }
    } catch {
      if (Number.isFinite(expiry) && expiry <= Date.now()) {
        throw new RuntimeHttpError(
          "Airtable authorization expired. Reconnect Airtable in Project Integrations.",
          503,
        );
      }
    }
  }
  if (accessToken) authHeader = "Bearer " + accessToken;
  if (!authHeader) {
    throw new Error(
      "Airtable authorization is missing. Reconnect Airtable in Project Integrations.",
    );
  }

  const providerUrl = String(connection.provider_url || "");
  if (!isUrlSafe(providerUrl) || new URL(providerUrl).protocol !== "https:") {
    throw new RuntimeHttpError(
      "The saved Airtable MCP endpoint is not a safe HTTPS URL.",
      503,
    );
  }
  const hostname = new URL(providerUrl).hostname.toLowerCase();
  if (hostname !== "airtable.com" && !hostname.endsWith(".airtable.com")) {
    throw new RuntimeHttpError(
      "The saved Airtable MCP endpoint does not match Airtable.",
      503,
    );
  }
  return {
    connection: { ...connection, provider_url: providerUrl },
    config: { ...config, resource_id: baseId },
    authHeader,
  };
}

async function callAirtableTool(
  providerUrl: string,
  authHeader: string,
  toolName: string,
  args: Record<string, unknown>,
): Promise<any> {
  const result = await mcpCallTool(providerUrl, "", toolName, args, authHeader);
  if (result?.isError) {
    const text = Array.isArray(result.content)
      ? result.content.map((item: any) => item?.text || "").join("\n")
      : "";
    throw new Error(text || "Airtable rejected the request.");
  }
  return result;
}

function getRecordId(value: any): string | null {
  if (!value || typeof value !== "object") return null;
  for (const key of ["recordId", "record_id", "id"]) {
    if (typeof value[key] === "string" && value[key].startsWith("rec")) {
      return value[key];
    }
  }
  for (const child of Object.values(value)) {
    if (child && typeof child === "object") {
      const found = getRecordId(child);
      if (found) return found;
    }
  }
  return null;
}

async function submitAirtableForm(
  project: any,
  body: any,
): Promise<Record<string, unknown>> {
  const { connection, config, authHeader } = await getAirtableConnection(
    project,
  );
  const baseId = String(config.resource_id);
  if (body.base_id && String(body.base_id) !== baseId) {
    throw new RuntimeHttpError(
      "The submitted base does not belong to this app.",
      400,
    );
  }

  const reference = normalizeAirtableFormReference(
    body.page_id || body.form_id || body.form_url,
  );
  let pageId = reference.pageId;
  if (!pageId && reference.shareId) {
    const pageResult = await callAirtableTool(
      connection.provider_url,
      authHeader,
      "list_pages_for_base",
      { baseId },
    );
    const pages = parseMcpToolJson(pageResult);
    pageId = resolveAirtablePageId(pages, reference.shareId);
  }
  if (!pageId) {
    throw new RuntimeHttpError(
      "The Airtable form page could not be resolved. Save the Airtable pageId (pag...) or share URL (shr...) from the published form.",
      400,
    );
  }

  const schemaResult = await callAirtableTool(
    connection.provider_url,
    authHeader,
    "get_form_schema",
    { baseId, pageId },
  );
  const schema = normalizeAirtableFormSchema(parseMcpToolJson(schemaResult));
  if (!Array.isArray(schema.fields) || schema.fields.length === 0) {
    throw new RuntimeHttpError(
      "Airtable returned no writable fields for this form.",
      502,
    );
  }
  const validation = validateAirtableFormFields(schema, body.fields);
  if (!validation.valid) throw new RuntimeHttpError(validation.message, 422);

  const args: Record<string, unknown> = {
    baseId,
    pageId,
    fields: validation.fields,
  };
  const interfaceId = schema.interfaceId || schema.interface_id;
  if (typeof interfaceId === "string" && interfaceId.startsWith("pbd")) {
    args.interfaceId = interfaceId;
  }
  const result = await callAirtableTool(
    connection.provider_url,
    authHeader,
    "submit_form",
    args,
  );
  const parsed = parseMcpToolJson(result);
  return { submitted: true, record_id: getRecordId(parsed) };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  const url = new URL(req.url);
  const queryProjectId = String(url.searchParams.get("project_id") || "");
  if (!origin) return response({ error: "A project origin is required." }, 403);

  let project: any;
  try {
    if (queryProjectId) project = await loadProject(queryProjectId);
    if (req.method === "OPTIONS") {
      if (!project || !isAllowedProjectOrigin(origin, project)) {
        return response({ error: "Origin is not allowed for this app." }, 403);
      }
      return response({ ok: true }, 204, origin);
    }
    if (req.method !== "POST") {
      return response(
        { error: "Method not allowed." },
        405,
        project && isAllowedProjectOrigin(origin, project) ? origin : null,
      );
    }
    if (!queryProjectId) {
      return response({ error: "Missing project_id in the runtime URL." }, 400);
    }
    if (!project) return response({ error: "App project not found." }, 404);
    if (!isAllowedProjectOrigin(origin, project)) {
      return response({ error: "Origin is not allowed for this app." }, 403);
    }
    if (!checkRateLimit(queryProjectId, req)) {
      return response(
        { error: "Too many submissions. Please wait a moment and try again." },
        429,
        origin,
      );
    }

    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > MAX_BODY_BYTES) {
      return response({ error: "Submission is too large." }, 413, origin);
    }
    const rawBody = await req.text();
    if (new TextEncoder().encode(rawBody).byteLength > MAX_BODY_BYTES) {
      return response({ error: "Submission is too large." }, 413, origin);
    }
    let body: any;
    try {
      body = JSON.parse(rawBody);
    } catch {
      return response({ error: "Invalid JSON request." }, 400, origin);
    }
    if (String(body.project_id || "") !== queryProjectId) {
      return response({ error: "Project id mismatch." }, 400, origin);
    }
    if (body.action !== "airtable.submit_form") {
      return response(
        { error: "This project runtime action is not supported yet." },
        400,
        origin,
      );
    }

    const result = await submitAirtableForm(project, body);
    return response({ ok: true, ...result }, 200, origin);
  } catch (error) {
    const message = safeErrorMessage(error);
    console.error("projectIntegrationRuntime failed", {
      projectId: queryProjectId,
      message,
    });
    const status = error instanceof RuntimeHttpError ? error.status : 502;
    return response(
      { ok: false, error: message },
      status,
      project && origin && isAllowedProjectOrigin(origin, project)
        ? origin
        : null,
    );
  }
});
