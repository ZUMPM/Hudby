// Generated from base44/functions/adminAction/entry.ts by scripts/build-provider-functions.mjs. Do not edit by hand.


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

// base44/functions/adminAction/entry.ts
import { createClient as createClient2 } from "npm:@supabase/supabase-js@2.118.0";

// hudby-virtual:hudby:runtime
var secrets = { get: (name) => Deno.env.get(name) };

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

// src/lib/openRouterModelHealth.js
function getUnavailableOpenRouterModelIds(events, now = Date.now(), windowMs = 15 * 60 * 1e3) {
  const grouped = /* @__PURE__ */ new Map();
  for (const event of Array.isArray(events) ? events : []) {
    const model = String(event?.model || "").toLowerCase();
    if (!model || String(event?.provider || "openrouter") !== "openrouter" || String(event?.source || "chat") !== "chat") continue;
    const timestamp = Date.parse(event?.created_date || "");
    if (!Number.isFinite(timestamp) || now - timestamp < 0 || now - timestamp > windowMs) continue;
    if (!grouped.has(model)) grouped.set(model, []);
    grouped.get(model).push({ ...event, timestamp });
  }
  const unavailable = /* @__PURE__ */ new Set();
  for (const [model, rows] of grouped) {
    const failures = rows.filter((row) => row.status === "failed" && row.error_type === "provider_unavailable");
    if (!failures.length) continue;
    const latestFailureAt = Math.max(...failures.map((row) => row.timestamp));
    const latestSuccessAt = Math.max(-Infinity, ...rows.filter((row) => row.status === "success").map((row) => row.timestamp));
    if (latestSuccessAt >= latestFailureAt) continue;
    const recentFailures = failures.filter((row) => row.timestamp > latestSuccessAt);
    const requestIds = new Set(recentFailures.map((row) => String(row.request_id || "")).filter(Boolean));
    const userIds = new Set(recentFailures.map((row) => String(row.user_id || "")).filter(Boolean));
    if (requestIds.size >= 3 && userIds.size >= 2) unavailable.add(model);
  }
  return unavailable;
}

// src/lib/openRouterModelVerification.js
var OPENROUTER_MODEL_TEST_MAX_OUTPUT_TOKENS = 16;
var OPENROUTER_MODEL_TEST_INPUT_TOKEN_CEILING = 64;
var OPENROUTER_MODEL_TEST_MAX_RESERVATION_USD = 0.01;
function estimateOpenRouterModelTestReservation(model) {
  const prompt = Number(model?.pricing?.prompt);
  const completion = Number(model?.pricing?.completion);
  const request = Number(model?.pricing?.request ?? 0);
  if (![prompt, completion, request].every((value) => Number.isFinite(value) && value >= 0)) return null;
  const estimated = OPENROUTER_MODEL_TEST_INPUT_TOKEN_CEILING * prompt + OPENROUTER_MODEL_TEST_MAX_OUTPUT_TOKENS * completion + request;
  const reservation = Math.max(1e-6, estimated * 2);
  if (!Number.isFinite(reservation) || reservation > OPENROUTER_MODEL_TEST_MAX_RESERVATION_USD) return null;
  return Number(reservation.toFixed(8));
}
function getOpenRouterModelTestMaxPrice(model) {
  const prompt = Number(model?.pricing?.prompt);
  const completion = Number(model?.pricing?.completion);
  const request = Number(model?.pricing?.request ?? 0);
  if (![prompt, completion, request].every((value) => Number.isFinite(value) && value >= 0)) return null;
  return {
    prompt: prompt * 2 * 1e6,
    completion: completion * 2 * 1e6,
    request: request * 2
  };
}
function validateOpenRouterModelTestResponse(selectedModel, payload) {
  const returnedModel = String(payload?.model || "");
  const content = String(payload?.choices?.[0]?.message?.content || "").trim();
  const normalize = (value) => String(value || "").toLowerCase().split(":")[0];
  if (!returnedModel || normalize(returnedModel) !== normalize(selectedModel)) {
    return { ok: false, error_code: "model_mismatch", error: "OpenRouter returned a different model than the one requested." };
  }
  if (!content) return { ok: false, error_code: "empty_completion", error: "The model returned an empty completion." };
  return { ok: true, response_model: returnedModel };
}
function classifyOpenRouterModelTestFailure(status, detail) {
  const text = String(detail || "").toLowerCase();
  if (status === 404 || /no endpoints|model not found|does not exist/.test(text)) return "model_unavailable";
  if (status === 429) return "rate_limited";
  if (status === 402 || /insufficient credits|payment required/.test(text)) return "account_billing";
  if (status >= 500) return "provider_error";
  if (/timeout|timed out|aborted/.test(text)) return "timeout";
  return "request_failed";
}

// base44/shared/accountDeletion.ts
async function runDeletionOperations(operations) {
  const results = await Promise.allSettled(
    operations.map(([, run]) => Promise.resolve().then(run))
  );
  return results.flatMap(
    (result, index) => result.status === "rejected" ? [operations[index][0]] : []
  );
}
async function removeUserStorageObjects(storage, bucketName, userId) {
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(userId)) {
    throw new Error("Invalid user storage prefix.");
  }
  const bucket = storage.from(bucketName);
  const paths = [];
  const walk = async (directory, depth = 0) => {
    if (depth > 12) {
      throw new Error("Storage folder nesting is unexpectedly deep.");
    }
    let offset = 0;
    while (true) {
      const { data, error } = await bucket.list(directory, {
        limit: 1e3,
        offset,
        sortBy: { column: "name", order: "asc" }
      });
      if (error) throw error;
      const entries = Array.isArray(data) ? data : [];
      for (const entry of entries) {
        if (typeof entry?.name !== "string" || !entry.name || entry.name === "." || entry.name === ".." || entry.name.includes("/") || entry.name.includes("\\")) {
          throw new Error("Storage returned an invalid folder entry.");
        }
        const path = `${directory}/${entry.name}`;
        if (entry.id !== null && entry.id !== void 0) {
          paths.push(path);
        } else {
          await walk(path, depth + 1);
        }
      }
      if (entries.length < 1e3) break;
      offset += entries.length;
    }
  };
  await walk(userId);
  for (let index = 0; index < paths.length; index += 100) {
    const { error } = await bucket.remove(paths.slice(index, index + 100));
    if (error) throw error;
  }
  return paths.length;
}

// base44/functions/adminAction/entry.ts
async function entry_default(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    await requireMfaForRequest(user.id, req);
    const body = await req.json().catch(() => ({}));
    const action = body.action;
    if (action === "self_export_data") return await exportUserData(base44, user.id);
    if (action === "self_check_subscriptions") return await checkSubscriptions(base44, user.id);
    if (action === "self_delete_data") return await deleteUserData(base44, user.id);
    if (action === "get_ai_provider_config") return await getAIProviderConfig(base44);
    const liveAdminClient = createAdminSupabaseClient();
    const { data: liveAdmin, error: liveAdminError } = await liveAdminClient.auth.admin.getUserById(user.id);
    if (liveAdminError) throw liveAdminError;
    if (liveAdmin?.user?.app_metadata?.role !== "admin") {
      return Response.json({ error: "Admin access required" }, { status: 403 });
    }
    switch (action) {
      case "run_openrouter_model_health_checks":
        return await runOpenRouterModelHealthChecks(body, user);
      case "list_users":
        return await listUsers(base44, body);
      case "get_user_details":
        return await getUserDetails(body);
      case "get_admin_overview":
        return await getAdminOverview();
      case "list_system_logs":
        return await listSystemLogs(body);
      case "update_role":
        return await updateRole(base44, body, user);
      case "toggle_deleted":
        return await toggleDeleted(base44, body, user);
      case "delete_user_data": {
        if (typeof body.user_id !== "string" || !body.user_id) return Response.json({ error: "A valid user_id is required." }, { status: 400 });
        const auditClient = createAdminSupabaseClient();
        await writeAdminAudit(auditClient, user, body.user_id, "account.personal_data_deletion_requested");
        const response = await deleteUserData(base44, body.user_id);
        if (response.ok) {
          try {
            await writeAdminAudit(auditClient, user, body.user_id, "account.personal_data_deletion_completed", { outcome: "success" });
          } catch (auditError) {
            console.error("Personal data deletion completed but its completion audit event could not be saved:", auditError?.message);
          }
        }
        return response;
      }
      case "list_audit_logs":
        return await listAuditLogs(body);
      case "list_pending_bots":
        return await listPendingBots(base44);
      case "approve_bot":
        return await setBotApproval(base44, body.bot_id, "approved");
      case "reject_bot":
        return await setBotApproval(base44, body.bot_id, "rejected");
      case "get_settings":
        return await getSettings(base44);
      case "update_settings":
        return await updateSettings(base44, body);
      default:
        return Response.json({ error: "Unknown action" }, { status: 400 });
    }
  } catch (error) {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
    return Response.json({
      error: error?.message || "Request failed.",
      ...error?.code ? { code: error.code } : {},
      ...Array.isArray(error?.failed_operations) ? { failed_operations: error.failed_operations } : {}
    }, { status });
  }
}
async function getAdminOverview() {
  const client = createAdminSupabaseClient();
  const since = new Date(Date.now() - 30 * 24 * 60 * 60 * 1e3).toISOString();
  const [users, deleted, banned, restricted, audit, failures, usage] = await Promise.all([
    client.schema("core").from("users").select("id", { count: "exact", head: true }),
    client.schema("core").from("users").select("id", { count: "exact", head: true }).eq("deleted", true),
    client.schema("core").from("users").select("id", { count: "exact", head: true }).eq("role", "banned"),
    client.schema("core").from("users").select("id", { count: "exact", head: true }).eq("role", "high_risk"),
    client.from("audit_logs").select("id", { count: "exact", head: true }).eq("category", "admin").gte("created_date", since),
    client.from("api_requests").select("id", { count: "exact", head: true }).gte("created_date", since).gte("status_code", 500),
    client.from("usage_records").select("id", { count: "exact", head: true }).gte("created_date", since)
  ]);
  for (const result of [users, deleted, banned, restricted, audit, failures, usage]) if (result.error) throw result.error;
  return Response.json({
    total_users: users.count || 0,
    deleted_users: deleted.count || 0,
    banned_users: banned.count || 0,
    restricted_users: restricted.count || 0,
    admin_events_30d: audit.count || 0,
    failed_requests_30d: failures.count || 0,
    usage_records_30d: usage.count || 0
  });
}
async function listSystemLogs(body) {
  const client = createAdminSupabaseClient();
  const page = Math.max(1, Number.parseInt(body?.page, 10) || 1);
  const perPage = Math.max(1, Math.min(100, Number.parseInt(body?.per_page, 10) || 50));
  let query = client.from("api_requests").select("id,created_date,endpoint,status_code,method,user_id,error_type,model,latency_ms,source,request_id", { count: "exact" }).order("created_date", { ascending: false }).range((page - 1) * perPage, page * perPage - 1);
  if (body?.errors_only === true) query = query.gte("status_code", 400);
  const search = typeof body?.search === "string" ? body.search.trim().slice(0, 100).replace(/[,%()]/g, " ") : "";
  if (search) query = query.or(`endpoint.ilike.%${search}%,request_id.ilike.%${search}%,error_type.ilike.%${search}%`);
  const { data, error, count } = await query;
  if (error) throw error;
  return Response.json({ logs: data || [], total: count || 0, page, per_page: perPage });
}
async function getUserDetails(body) {
  const userId = typeof body?.user_id === "string" ? body.user_id.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(userId)) {
    return Response.json({ error: "A valid user_id is required." }, { status: 400 });
  }
  const client = createAdminSupabaseClient();
  const { data: authResult, error: authError } = await client.auth.admin.getUserById(userId);
  if (authError && authError.status !== 404 && authError.code !== "user_not_found") throw authError;
  const authUser = authResult?.user || null;
  const [profile, wallet, payments, transactions, usage, requests, factors, audit] = await Promise.all([
    client.schema("core").from("users").select("id,email,full_name,role,deleted,created_date,updated_date").eq("id", userId).maybeSingle(),
    client.from("wallets").select("balance,reserved,total_credits,total_spent,currency").eq("user_id", userId).maybeSingle(),
    client.from("payments").select("id,created_date,amount_cents,credit_cents,status,provider,currency").eq("user_id", userId).order("created_date", { ascending: false }).limit(20),
    client.from("transactions").select("id,created_date,amount,type,status,provider,balance_after").eq("user_id", userId).order("created_date", { ascending: false }).limit(25),
    client.from("usage_records").select("id,created_date,provider,model,input_tokens,output_tokens,total_tokens,provider_cost_cents,customer_charge_cents,latency_ms,status,error_type").eq("user_id", userId).order("created_date", { ascending: false }).limit(25),
    client.from("api_requests").select("id,created_date,endpoint,status_code,method,error_type,model,latency_ms,source,request_id").eq("user_id", userId).order("created_date", { ascending: false }).limit(25),
    authUser ? client.auth.admin.mfa.listFactors({ userId }) : Promise.resolve({ data: { factors: [] }, error: null }),
    client.from("audit_logs").select("id,created_date,severity,action,description,actor_email,actor_id").eq("category", "admin").eq("target_id", userId).order("created_date", { ascending: false }).limit(25)
  ]);
  for (const result of [profile, wallet, payments, transactions, usage, requests, factors, audit]) {
    if (result.error) throw result.error;
  }
  if (!authUser && !profile.data) return Response.json({ error: "Account record not found." }, { status: 404 });
  const verifiedFactors = (factors.data?.factors || []).filter((factor) => factor.status === "verified");
  return Response.json({
    account: {
      id: userId,
      email: authUser?.email || profile.data?.email || null,
      role: authUser?.app_metadata?.role || profile.data?.role || "user",
      deleted: authUser?.app_metadata?.deleted === true || profile.data?.deleted === true,
      permanently_removed: !authUser,
      created_at: authUser?.created_at || profile.data?.created_date || null,
      last_sign_in_at: authUser?.last_sign_in_at || null,
      banned_until: authUser?.banned_until || null,
      mfa_enrolled: verifiedFactors.length > 0,
      mfa_factor_count: verifiedFactors.length
    },
    profile: profile.data || null,
    wallet: wallet.data || null,
    payments: payments.data || [],
    transactions: transactions.data || [],
    usage: usage.data || [],
    api_requests: requests.data || [],
    audit: audit.data || []
  });
}
async function writeAdminAudit(client, actor, targetId, action, metadata = {}) {
  const { error } = await client.from("audit_logs").insert({
    severity: "info",
    category: "admin",
    target_type: "user",
    target_id: targetId,
    action,
    description: action.replace(/[._]/g, " "),
    actor_id: actor.id,
    actor_email: actor.email || null,
    metadata: { ...metadata, source: "admin_console" }
  });
  if (error) {
    console.error("Admin audit write failed:", error.message);
    throw new Error("The operation could not complete because its audit record could not be saved.");
  }
}
async function listAuditLogs(body) {
  const client = createAdminSupabaseClient();
  const page = Math.max(1, Number.parseInt(body?.page, 10) || 1);
  const perPage = Math.max(1, Math.min(100, Number.parseInt(body?.per_page, 10) || 25));
  let query = client.from("audit_logs").select("id,created_date,severity,category,action,description,target_type,target_id,actor_email,actor_id", { count: "exact" }).eq("category", "admin").order("created_date", { ascending: false }).range((page - 1) * perPage, page * perPage - 1);
  if (typeof body?.severity === "string" && body.severity) query = query.eq("severity", body.severity.slice(0, 20));
  const { data, error, count } = await query;
  if (error) throw error;
  return Response.json({ events: data || [], total: count || 0, page, per_page: perPage });
}
async function listUsers(_base44, body) {
  const client = createAdminSupabaseClient();
  const search = typeof body?.search === "string" ? body.search.trim().slice(0, 100) : "";
  const page = Math.max(1, Number.parseInt(body?.page, 10) || 1);
  const perPage = Math.max(1, Math.min(100, Number.parseInt(body?.per_page, 10) || 25));
  let query = client.schema("core").from("users").select("id,email,full_name,role,deleted,created_date,updated_date", { count: "exact" }).order("created_date", { ascending: false }).range((page - 1) * perPage, page * perPage - 1);
  if (search) {
    const safe = search.replace(/[,%()]/g, " ").trim();
    const clauses = [`email.ilike.%${safe}%`, `full_name.ilike.%${safe}%`];
    if (/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(safe)) clauses.push(`id.eq.${safe}`);
    query = query.or(clauses.join(","));
  }
  const { data, error, count } = await query;
  if (error) throw error;
  const rows = data || [];
  const authRows = await Promise.all(rows.map(async (row) => {
    const { data: authData, error: authError } = await client.auth.admin.getUserById(row.id);
    if (authError && authError.status !== 404 && authError.code !== "user_not_found") throw authError;
    return [row.id, authData?.user || null];
  }));
  const authById = new Map(authRows);
  const ids = rows.map((row) => row.id).filter(Boolean);
  let balances = /* @__PURE__ */ new Map();
  if (ids.length) {
    const { data: wallets, error: walletError } = await client.from("wallets").select("user_id,balance").in("user_id", ids);
    if (walletError) throw walletError;
    balances = new Map((wallets || []).map((wallet) => [wallet.user_id, Number(wallet.balance || 0)]));
  }
  return Response.json({
    users: rows.map((row) => ({
      id: row.id,
      email: authById.get(row.id)?.email || row.email,
      full_name: row.full_name,
      role: authById.get(row.id)?.app_metadata?.role || row.role || "user",
      created_date: row.created_date,
      updated_date: row.updated_date,
      last_sign_in_at: authById.get(row.id)?.last_sign_in_at || null,
      banned_until: authById.get(row.id)?.banned_until || null,
      balance: balances.get(row.id) || 0,
      permanently_removed: !authById.get(row.id),
      deleted: !!authById.get(row.id) && (authById.get(row.id)?.app_metadata?.deleted === true || row.deleted === true),
      status: !authById.get(row.id) ? "permanently_removed" : authById.get(row.id)?.app_metadata?.deleted === true || row.deleted === true ? "deleted" : (authById.get(row.id)?.app_metadata?.role || row.role) === "banned" ? "banned" : (authById.get(row.id)?.app_metadata?.role || row.role) === "high_risk" ? "restricted" : "active"
    })),
    total: count || 0,
    page,
    per_page: perPage,
    total_pages: Math.ceil((count || 0) / perPage)
  });
}
async function updateRole(base44, body, adminUser) {
  const { user_id, role } = body;
  if (!user_id) return Response.json({ error: "user_id is required" }, { status: 400 });
  if (!["admin", "user", "high_risk", "banned"].includes(role))
    return Response.json({ error: "Invalid role" }, { status: 400 });
  if (user_id === adminUser.id && role !== "admin")
    return Response.json({ error: "You cannot remove your own admin role" }, { status: 400 });
  const adminClient = createAdminSupabaseClient();
  const { data, error } = await adminClient.auth.admin.getUserById(user_id);
  if (error) throw error;
  if (!data?.user) {
    return Response.json({ error: "The requested account could not be found." }, { status: 404 });
  }
  const previousMetadata = data.user.app_metadata || {};
  const { data: currentProfile, error: currentProfileError } = await adminClient.schema("core").from("users").select("id,role").eq("id", user_id).maybeSingle();
  if (currentProfileError) throw currentProfileError;
  if (!currentProfile) return Response.json({ error: "The account profile record is missing." }, { status: 409 });
  const previousRole = previousMetadata.role || currentProfile.role || "user";
  let effectiveRole = role;
  const nextMetadata = { ...previousMetadata, role };
  if (role === "banned" && previousRole !== "banned") {
    nextMetadata.suspended_from_role = previousRole;
  } else if (previousRole === "banned" && role === "user") {
    const priorRole = previousMetadata.suspended_from_role;
    effectiveRole = ["admin", "user", "high_risk"].includes(priorRole) ? priorRole : "user";
    nextMetadata.role = effectiveRole;
    delete nextMetadata.suspended_from_role;
  } else if (previousRole === "banned" && role !== "banned") {
    delete nextMetadata.suspended_from_role;
  }
  await writeAdminAudit(adminClient, adminUser, user_id, "account.role_change_requested", { previous_role: previousRole, requested_role: effectiveRole });
  const { error: metadataError } = await adminClient.auth.admin.updateUserById(user_id, {
    app_metadata: nextMetadata
  });
  if (metadataError) throw metadataError;
  const { data: profile, error: profileError } = await adminClient.schema("core").from("users").update({ role: effectiveRole }).eq("id", user_id).select("id").maybeSingle();
  if (profileError || !profile) {
    const { error: rollbackError } = await adminClient.auth.admin.updateUserById(user_id, {
      app_metadata: previousMetadata
    });
    if (rollbackError) {
      console.error("Failed to roll back Auth role metadata after core.users update failure:", rollbackError.message);
      const rollback = new Error("Account role synchronization failed and automatic rollback needs attention.");
      rollback.status = 503;
      rollback.code = "account_role_rollback_failed";
      throw rollback;
    }
    if (profileError) throw profileError;
    const missing = new Error("The account profile record is missing. The role change was not retained.");
    missing.status = 409;
    missing.code = "account_profile_missing";
    throw missing;
  }
  try {
    await writeAdminAudit(adminClient, adminUser, user_id, "account.role_changed", { previous_role: previousRole, role: effectiveRole });
  } catch (auditError) {
    console.error("Role change completed but its completion audit event could not be saved:", auditError?.message);
  }
  return Response.json({ success: true, user_id, role: effectiveRole });
}
async function exportUserData(base44, userId) {
  const [
    users,
    conversations,
    messages,
    bots,
    botVotes,
    codeProjects,
    codeTasks,
    apiKeys,
    connectors,
    userSettings,
    transactions,
    usageRecords,
    apiRequests,
    payments,
    affLinks,
    affClicks,
    affSignups
  ] = await Promise.all([
    base44.asServiceRole.entities.User.list().then((r) => Array.isArray(r) ? r : r.items || []),
    base44.asServiceRole.entities.Conversation.filter({ created_by_id: userId }, { limit: 500 }).then((r) => r.items || []),
    base44.asServiceRole.entities.Message.filter({ created_by_id: userId }, { limit: 500 }).then((r) => r.items || []),
    base44.asServiceRole.entities.Bot.filter({ user_id: userId }, { limit: 500 }).then((r) => r.items || []),
    base44.asServiceRole.entities.BotVote.filter({ user_id: userId }, { limit: 500 }).then((r) => r.items || []),
    base44.asServiceRole.entities.CodeProject.filter({ created_by_id: userId }, { limit: 100 }).then((r) => r.items || []),
    base44.asServiceRole.entities.CodeTask.filter({ user_id: userId }, { limit: 200 }).then((r) => r.items || []),
    base44.asServiceRole.entities.ApiKey.filter({ created_by_id: userId }, { limit: 200 }).then((r) => r.items || []),
    base44.asServiceRole.entities.ConnectorConnection.filter({ user_id: userId }, { limit: 200 }).then((r) => r.items || []),
    base44.asServiceRole.entities.UserSettings.filter({ created_by_id: userId }, { limit: 10 }).then((r) => r.items || []),
    base44.asServiceRole.entities.Transaction.filter({ user_id: userId }, { limit: 500 }).then((r) => r.items || []),
    base44.asServiceRole.entities.UsageRecord.filter({ user_id: userId }, { limit: 500 }).then((r) => r.items || []),
    base44.asServiceRole.entities.ApiRequest.filter({ user_id: userId }, { limit: 500 }).then((r) => r.items || []),
    base44.asServiceRole.entities.Payment.filter({ user_id: userId }, { limit: 200 }).then((r) => r.items || []),
    base44.asServiceRole.entities.AffiliateLink.filter({ user_id: userId }, { limit: 100 }).then((r) => r.items || []),
    base44.asServiceRole.entities.AffiliateClick.filter({ affiliate_user_id: userId }, { limit: 200 }).then((r) => r.items || []),
    base44.asServiceRole.entities.AffiliateSignup.filter({ affiliate_user_id: userId }, { limit: 200 }).then((r) => r.items || [])
  ]);
  const u = users.find((x) => x.id === userId) || {};
  return Response.json({
    exported_at: (/* @__PURE__ */ new Date()).toISOString(),
    user: { id: u.id, email: u.email, full_name: u.full_name, role: u.role, created_date: u.created_date },
    data: {
      conversations,
      messages,
      bots,
      botVotes,
      codeProjects,
      codeTasks,
      apiKeys,
      connectors,
      userSettings,
      transactions,
      usageRecords,
      apiRequests,
      payments,
      affLinks,
      affClicks,
      affSignups
    }
  });
}
function createAdminSupabaseClient() {
  const url = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceRoleKey) {
    const error = new Error("Account status service is unavailable.");
    error.status = 503;
    error.code = "account_status_unavailable";
    throw error;
  }
  return createClient2(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false }
  });
}
async function setUserDeletedStatus(adminClient, userId, deleted, { erasePersonalData = false } = {}) {
  const { data, error } = await adminClient.auth.admin.getUserById(userId);
  if (error) throw error;
  if (!data?.user) {
    const notFound = new Error("The requested account could not be found.");
    notFound.status = 404;
    notFound.code = "user_not_found";
    throw notFound;
  }
  const previous = data.user.app_metadata || {};
  const previousUserMetadata = data.user.user_metadata || {};
  const update = { app_metadata: { ...previous, deleted } };
  if (deleted && erasePersonalData) {
    update.user_metadata = { ...previousUserMetadata, full_name: null, avatar_url: null, purpose: null, staticbot_verification: null, deleted: null };
  }
  const { error: authError } = await adminClient.auth.admin.updateUserById(userId, update);
  if (authError) throw authError;
  const { data: profile, error: profileError } = await adminClient.schema("core").from("users").update({ deleted, ...deleted && erasePersonalData ? { full_name: null } : {} }).eq("id", userId).select("id").maybeSingle();
  if (profileError || !profile) {
    const { error: rollbackError } = await adminClient.auth.admin.updateUserById(userId, {
      app_metadata: previous,
      user_metadata: previousUserMetadata
    });
    if (rollbackError) {
      console.error("Account status rollback failed:", rollbackError.message);
      const rollback = new Error("Account status synchronization failed and automatic rollback needs attention.");
      rollback.status = 503;
      rollback.code = "account_status_rollback_failed";
      throw rollback;
    }
    if (profileError) throw profileError;
    const missing = new Error("The account profile record is missing. No status change was retained.");
    missing.status = 409;
    missing.code = "account_profile_missing";
    throw missing;
  }
}
async function deleteUserData(base44, userId) {
  if (typeof userId !== "string" || !userId.trim()) {
    return Response.json({ error: "A valid user_id is required." }, { status: 400 });
  }
  const entities = base44.asServiceRole.entities;
  const serviceClient = createAdminSupabaseClient();
  const operations = [
    ["conversations", () => entities.Conversation.deleteMany({ created_by_id: userId })],
    ["messages", () => entities.Message.deleteMany({ created_by_id: userId })],
    ["bot_chats", () => entities.BotChat.deleteMany({ created_by_id: userId })],
    ["bots", () => entities.Bot.deleteMany({ user_id: userId })],
    ["bot_votes", () => entities.BotVote.deleteMany({ user_id: userId })],
    ["code_projects", () => entities.CodeProject.deleteMany({ created_by_id: userId })],
    ["code_tasks", () => entities.CodeTask.deleteMany({ user_id: userId })],
    ["link_projects", () => entities.LinkProject.deleteMany({ created_by_id: userId })],
    ["knowledge_files", () => entities.KnowledgeFile.deleteMany({ user_id: userId })],
    ["api_keys", () => entities.ApiKey.deleteMany({ created_by_id: userId })],
    ["connector_connections", () => entities.ConnectorConnection.deleteMany({ user_id: userId })],
    ["connector_credentials", () => entities.ConnectorCredentials.deleteMany({ user_id: userId })],
    ["oauth_sessions", () => entities.OAuthSession.deleteMany({ user_id: userId })],
    ["user_settings", () => entities.UserSettings.deleteMany({ created_by_id: userId })],
    ["user_sources", async () => {
      const { error } = await serviceClient.from("user_sources").delete().eq("user_id", userId);
      if (error) throw error;
    }],
    ["source_projects", async () => {
      const { error } = await serviceClient.from("source_projects").delete().eq("user_id", userId);
      if (error) throw error;
    }],
    ["image_generation_privacy", async () => {
      const { error } = await serviceClient.from("image_generations").update({
        prompt: "",
        settings: {},
        storage_paths: [],
        error_message: null
      }).eq("user_id", userId);
      if (error) throw error;
    }],
    ["video_generation_privacy", async () => {
      const { error } = await serviceClient.from("video_generations").update({
        prompt: "",
        settings: {},
        error_message: null
      }).eq("user_id", userId);
      if (error) throw error;
    }],
    ["rate_limit_states", async () => {
      const { error } = await serviceClient.from("rate_limit_states").delete().in("scope", [`uc:${userId}`, `rpm:${userId}`]);
      if (error) throw error;
    }],
    ["usage_record_links", async () => {
      const { error } = await serviceClient.from("usage_records").update({
        conversation_id: null,
        api_key_id: null
      }).eq("user_id", userId);
      if (error) throw error;
    }],
    ["api_request_key_links", async () => {
      const { error } = await serviceClient.from("api_requests").update({
        api_key_id: null
      }).eq("user_id", userId);
      if (error) throw error;
    }],
    ["chat_attachments", () => removeUserStorageObjects(serviceClient.storage, "chat-attachments", userId)],
    ["affiliate_links", () => entities.AffiliateLink.deleteMany({ user_id: userId })],
    ["affiliate_clicks", () => entities.AffiliateClick.deleteMany({ affiliate_user_id: userId })],
    ["affiliate_signups", () => entities.AffiliateSignup.deleteMany({ affiliate_user_id: userId })],
    ["referred_signup_attribution", () => entities.AffiliateSignup.deleteMany({ new_user_id: userId })]
  ];
  const failedOperations = await runDeletionOperations(operations);
  if (failedOperations.length) {
    const error = new Error("Some personal data could not be deleted. No account deletion was finalized; please retry.");
    error.status = 503;
    error.code = "account_deletion_incomplete";
    error.failed_operations = failedOperations;
    throw error;
  }
  await setUserDeletedStatus(serviceClient, userId, true, { erasePersonalData: true });
  return Response.json({
    success: true,
    user_id: userId,
    message: "Personal data deleted. Account marked as deleted. Payment and usage records retained."
  });
}
async function toggleDeleted(_base44, body, adminUser) {
  const { user_id, deleted } = body;
  if (typeof user_id !== "string" || !user_id) return Response.json({ error: "A valid user_id is required." }, { status: 400 });
  if (typeof deleted !== "boolean") return Response.json({ error: "deleted (boolean) is required" }, { status: 400 });
  if (deleted) return Response.json({ error: "Temporary access restrictions must use the banned role. Personal data deletion is handled by the account deletion workflow." }, { status: 400 });
  const client = createAdminSupabaseClient();
  await writeAdminAudit(client, adminUser, user_id, deleted ? "account.disable_requested" : "account.restore_requested", { deleted });
  await setUserDeletedStatus(client, user_id, deleted);
  try {
    await writeAdminAudit(client, adminUser, user_id, deleted ? "account.disabled" : "account.restored", { deleted, outcome: "success" });
  } catch (auditError) {
    console.error("Account status changed but its completion audit event could not be saved:", auditError?.message);
  }
  return Response.json({ success: true, user_id, deleted, status: deleted ? "deleted" : "active" });
}
async function listPendingBots(base44) {
  const page = await base44.asServiceRole.entities.Bot.filter(
    { approval_status: "pending" },
    { sort: "-created_date", limit: 100 }
  );
  return Response.json({ bots: page.items || [] });
}
async function setBotApproval(base44, botId, status) {
  if (!botId) return Response.json({ error: "bot_id is required" }, { status: 400 });
  const update = { approval_status: status };
  if (status === "rejected") update.visibility = "private";
  await base44.asServiceRole.entities.Bot.update(botId, update);
  return Response.json({ success: true, bot_id: botId, approval_status: status });
}
async function checkSubscriptions(base44, userId) {
  const page = await base44.asServiceRole.entities.Payment.filter(
    { user_id: userId, status: "succeeded" },
    { sort: "-created_date", limit: 50 }
  );
  const payments = page.items || [];
  const recurring = payments.filter((p) => p.metadata?.frequency && p.metadata.frequency !== "one_time").map((p) => ({
    amount_cents: p.amount_cents,
    frequency: p.metadata.frequency,
    created_date: p.created_date
  }));
  return Response.json({
    has_recurring_payment_history: recurring.length > 0,
    recurring_payments: recurring
  });
}
async function getSettings(base44) {
  const page = await base44.asServiceRole.entities.PlatformSettings.filter({}, { limit: 1 });
  const settings = page.items?.[0];
  return Response.json({
    payment_multiplier: settings?.payment_multiplier ?? 10,
    maintenance_mode: settings?.maintenance_mode ?? false,
    maintenance_message: settings?.maintenance_message || "",
    ai_provider: "openrouter",
    openrouter_default_model: settings?.openrouter_default_model || "openrouter/auto",
    settings_id: settings?.id
  });
}
async function updateSettings(base44, body) {
  const page = await base44.asServiceRole.entities.PlatformSettings.filter({}, { limit: 1 });
  const existing = page.items?.[0];
  const updates = {};
  if (typeof body.payment_multiplier === "number") {
    if (body.payment_multiplier <= 0)
      return Response.json({ error: "payment_multiplier must be a positive number" }, { status: 400 });
    updates.payment_multiplier = body.payment_multiplier;
  }
  if (typeof body.maintenance_mode === "boolean") {
    updates.maintenance_mode = body.maintenance_mode;
  }
  if (typeof body.maintenance_message === "string") {
    updates.maintenance_message = body.maintenance_message.slice(0, 500);
  }
  if (body.ai_provider !== void 0 && body.ai_provider !== "openrouter") {
    return Response.json({ error: "OpenRouter is the only supported AI provider." }, { status: 400 });
  }
  updates.ai_provider = "openrouter";
  if (typeof body.openrouter_default_model === "string") {
    const model = body.openrouter_default_model.trim();
    if (!/^[a-z0-9_.-]+\/[a-z0-9_.:-]+$/i.test(model))
      return Response.json({ error: "Invalid OpenRouter model ID" }, { status: 400 });
    updates.openrouter_default_model = model.slice(0, 160);
  }
  if (existing) {
    await base44.asServiceRole.entities.PlatformSettings.update(existing.id, updates);
  } else {
    await base44.asServiceRole.entities.PlatformSettings.create({
      payment_multiplier: updates.payment_multiplier ?? 10,
      maintenance_mode: updates.maintenance_mode ?? false,
      maintenance_message: updates.maintenance_message || "",
      ai_provider: "openrouter",
      openrouter_default_model: updates.openrouter_default_model || "openrouter/auto"
    });
  }
  return Response.json({ success: true, ...updates });
}
var openRouterCatalogCache = null;
var openRouterModelHealthCache = null;
async function getTemporarilyUnavailableChatModelIds() {
  if (openRouterModelHealthCache && Date.now() - openRouterModelHealthCache.at < 3e4) return openRouterModelHealthCache.unavailableIds;
  try {
    const since = new Date(Date.now() - 15 * 60 * 1e3).toISOString();
    const { data, error } = await createAdminSupabaseClient().from("usage_records").select("model,provider,source,user_id,request_id,status,error_type,created_date").eq("provider", "openrouter").eq("source", "chat").gte("created_date", since).order("created_date", { ascending: false }).limit(2e3);
    if (error) throw error;
    const unavailableIds = getUnavailableOpenRouterModelIds(data || []);
    openRouterModelHealthCache = { unavailableIds, at: Date.now() };
    return unavailableIds;
  } catch (error) {
    console.warn("[aiProvider] model health lookup failed; leaving catalogue unchanged:", error?.message || error);
    return /* @__PURE__ */ new Set();
  }
}
async function runOpenRouterModelHealthChecks(body, adminUser) {
  const apiKey = secrets.get("OPENROUTER_API_KEY");
  if (!apiKey) return Response.json({ error: "OpenRouter API key is not configured." }, { status: 503 });
  const client = createAdminSupabaseClient();
  const batchSize = Math.max(1, Math.min(5, Number.parseInt(body?.limit, 10) || 5));
  const { data: recentChecks, error: checksError } = await client.from("openrouter_model_health_checks").select("model_id,status,tested_at").gte("tested_at", new Date(Date.now() - 6 * 60 * 60 * 1e3).toISOString());
  if (checksError) throw checksError;
  const recentlyTested = new Set((recentChecks || []).map((row) => String(row.model_id).toLowerCase()));
  const response = await fetch("https://openrouter.ai/api/v1/models?endpoints=%2Fapi%2Fv1%2Fchat%2Fcompletions&output_modalities=text", {
    headers: { Authorization: `Bearer ${apiKey}`, "HTTP-Referer": "https://hudby.io", "X-Title": "Hudby" },
    signal: AbortSignal.timeout(2e4)
  });
  if (!response.ok) throw new Error(`OpenRouter catalogue request failed (${response.status}). No model tests were started.`);
  const catalogue = await response.json();
  const models = Array.isArray(catalogue?.data) ? catalogue.data : [];
  const candidates = models.filter((model) => {
    const id = String(model?.id || "").toLowerCase();
    const pricing = model?.pricing || {};
    const prompt = Number(pricing.prompt), completion = Number(pricing.completion);
    return id && !recentlyTested.has(id) && Number.isFinite(prompt) && prompt >= 0 && Number.isFinite(completion) && completion >= 0 && (prompt > 0 || completion > 0);
  }).map((model) => ({ model, reservation: estimateOpenRouterModelTestReservation(model) })).filter((item) => item.reservation !== null).slice(0, batchSize);
  const results = [];
  let budgetExhausted = false;
  for (const item of candidates) {
    const model = item.model;
    const modelId = String(model.id);
    const reservation = Number(item.reservation);
    const { data: reservationId, error: reserveError } = await client.rpc("reserve_openrouter_model_health_test", {
      p_model_id: modelId,
      p_reserved_usd: reservation
    });
    if (reserveError) throw reserveError;
    if (!reservationId) {
      budgetExhausted = true;
      break;
    }
    const startedAt = Date.now();
    let status = "indeterminate";
    let errorCode = null;
    let errorMessage = null;
    let responseModel = null;
    let reportedCost = 0;
    try {
      const testResponse = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": "https://hudby.io",
          "X-Title": "Hudby"
        },
        body: JSON.stringify({
          model: modelId,
          messages: [{ role: "user", content: "Reply OK." }],
          max_tokens: 16,
          temperature: 0,
          stream: false,
          usage: { include: true },
          provider: { max_price: getOpenRouterModelTestMaxPrice(model) }
        }),
        signal: AbortSignal.timeout(15e3)
      });
      const payload = await testResponse.json().catch(() => ({}));
      const usage = payload?.usage || {};
      const rawCost = Number(usage.provider_cost_usd ?? usage.cost ?? usage.total_cost ?? 0);
      if (Number.isFinite(rawCost) && rawCost > 0) reportedCost = rawCost;
      if (testResponse.ok) {
        const validation = validateOpenRouterModelTestResponse(modelId, payload);
        status = validation.ok ? "passed" : "failed";
        responseModel = validation.response_model || String(payload?.model || "") || null;
        errorCode = validation.error_code || null;
        errorMessage = validation.error || null;
      } else {
        errorCode = classifyOpenRouterModelTestFailure(testResponse.status, payload?.error?.message || payload?.message || "");
        status = ["rate_limited", "account_billing", "provider_error", "timeout"].includes(errorCode) ? "indeterminate" : "failed";
        errorMessage = String(payload?.error?.message || payload?.message || `OpenRouter returned HTTP ${testResponse.status}.`).slice(0, 500);
      }
    } catch (error) {
      status = "indeterminate";
      errorCode = classifyOpenRouterModelTestFailure(0, error?.message || "");
      errorMessage = String(error?.message || "Model test request failed.").slice(0, 500);
    }
    const accountedCost = Math.max(reservation, reportedCost);
    const { error: finishError } = await client.rpc("finish_openrouter_model_health_test", {
      p_run_id: reservationId,
      p_status: status,
      p_actual_cost_usd: accountedCost,
      p_response_model: responseModel,
      p_error_code: errorCode,
      p_error_message: errorMessage,
      p_latency_ms: Date.now() - startedAt
    });
    if (finishError) throw finishError;
    results.push({ model_id: modelId, status, error_code: errorCode, cost_accounted_usd: accountedCost });
  }
  const { data: budget, error: budgetError } = await client.from("openrouter_model_health_budget").select("hard_limit_usd,reserved_usd,actual_cost_usd").eq("id", 1).single();
  if (budgetError) throw budgetError;
  return Response.json({
    results,
    tested: results.length,
    budget_exhausted: budgetExhausted,
    budget: {
      hard_limit_usd: Number(budget.hard_limit_usd),
      accounted_usd: Number(budget.actual_cost_usd),
      reserved_usd: Number(budget.reserved_usd),
      remaining_usd: Math.max(0, Number(budget.hard_limit_usd) - Number(budget.actual_cost_usd) - Number(budget.reserved_usd))
    }
  });
}
async function getVerifiedOpenRouterModelIds() {
  try {
    const { data, error } = await createAdminSupabaseClient().from("openrouter_model_health_checks").select("model_id").eq("status", "passed").gte("tested_at", new Date(Date.now() - 6 * 60 * 60 * 1e3).toISOString());
    if (error) throw error;
    return new Set((data || []).map((row) => String(row.model_id).toLowerCase()));
  } catch (error) {
    console.warn("[aiProvider] verified model lookup failed; hiding unverified models:", error?.message || error);
    return /* @__PURE__ */ new Set();
  }
}
async function getAIProviderConfig(base44) {
  const page = await base44.asServiceRole.entities.PlatformSettings.filter({}, { limit: 1 });
  const settings = page.items?.[0] || {};
  const provider = "openrouter";
  const storedDefaultModel = settings.openrouter_default_model || "openrouter/auto";
  const defaultModel = ["openrouter/free", "hudby-free"].includes(String(storedDefaultModel).toLowerCase()) ? "openrouter/auto" : storedDefaultModel;
  const auto = {
    id: "openrouter/auto",
    name: "Hudby Auto",
    description: "Hudby selects a suitable model through OpenRouter Auto Router.",
    context_length: 0,
    pricing: {},
    architecture: {},
    supported_parameters: ["tools", "response_format"],
    provider: "Hudby",
    featured: true
  };
  const autoCode = {
    id: "openrouter/auto-code",
    name: "Hudby Code",
    description: "OpenRouter Auto Code router, tuned for multi-file coding and agent workflows.",
    context_length: 0,
    pricing: {},
    architecture: {},
    supported_parameters: ["tools", "response_format"],
    provider: "Hudby",
    featured: true
  };
  const key = secrets.get("OPENROUTER_API_KEY");
  if (!key) return Response.json({ provider, default_model: defaultModel, models: [], error: "OpenRouter API key is not configured." }, { status: 503 });
  const orderedModels = (catalog, unavailableIds2 = /* @__PURE__ */ new Set(), verifiedIds2 = /* @__PURE__ */ new Set()) => {
    const rest = catalog.filter((model) => {
      const id = String(model?.id || "").toLowerCase();
      const prompt = Number(model?.pricing?.prompt);
      const completion = Number(model?.pricing?.completion);
      const request = Number(model?.pricing?.request ?? 0);
      const freeModel = ["openrouter/free", "hudby-free"].includes(id) || Number.isFinite(prompt) && prompt === 0 && Number.isFinite(completion) && completion === 0 && Number.isFinite(request) && request === 0;
      return !freeModel && !unavailableIds2.has(id) && verifiedIds2.has(id) && !["openrouter/auto", "openrouter/auto-code"].includes(id);
    });
    return [auto, autoCode, ...rest];
  };
  if (!openRouterCatalogCache || Date.now() - openRouterCatalogCache.at > 15 * 60 * 1e3) {
    const response = await fetch("https://openrouter.ai/api/v1/models?endpoints=%2Fapi%2Fv1%2Fchat%2Fcompletions&output_modalities=text", {
      headers: { Authorization: `Bearer ${key}`, "HTTP-Referer": "https://hudby.io", "X-Title": "Hudby" },
      signal: AbortSignal.timeout(2e4)
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      const cached = openRouterCatalogCache?.models || [];
      const [unavailableIds2, verifiedIds2] = await Promise.all([getTemporarilyUnavailableChatModelIds(), getVerifiedOpenRouterModelIds()]);
      return Response.json({
        provider,
        default_model: defaultModel,
        models: orderedModels(cached, unavailableIds2, verifiedIds2),
        error: `OpenRouter catalogue refresh failed (${response.status}); using the last available list.`,
        detail
      });
    }
    const payload = await response.json();
    const models = Array.isArray(payload?.data) ? payload.data.filter((model) => {
      const outputs = model?.architecture?.output_modalities;
      if (Array.isArray(outputs) && !outputs.includes("text")) return false;
      const promptRate = Number(model.pricing?.prompt);
      const completionRate = Number(model.pricing?.completion);
      return Number.isFinite(promptRate) && promptRate >= 0 && Number.isFinite(completionRate) && completionRate >= 0 && (promptRate > 0 || completionRate > 0);
    }).map((model) => {
      const provider2 = String(model.id || "").split("/")[0] || "OpenRouter";
      const logoAliases = {
        "meta-llama": "meta",
        "mistralai": "mistral",
        "x-ai": "xai",
        "z-ai": "zhipuai",
        "qwen": "alibaba",
        "moonshotai": "moonshot",
        "bytedance-seed": "bytedance",
        "01-ai": "01ai",
        "nousresearch": "nous",
        "deepseek-ai": "deepseek",
        "meta-llama": "meta",
        "qwen": "alibaba",
        "alibaba": "alibaba",
        "arcee-ai": "arcee",
        "ibm-granite": "ibm",
        "allenai": "allenai",
        "stepfun": "stepfun",
        "tencent": "tencent",
        "baidu": "baidu",
        "xiaomi": "xiaomi",
        "reka": "reka",
        "upstage": "upstage",
        "liquid": "liquid",
        "minimax": "minimax",
        "nvidia": "nvidia",
        "amazon": "amazon",
        "perplexity": "perplexity",
        "cohere": "cohere",
        "microsoft": "microsoft",
        "ai21": "ai21",
        "groq": "groq",
        "cerebras": "cerebras",
        "sambanova": "sambanova",
        "deepinfra": "deepinfra",
        "fireworks": "fireworks",
        "together": "together",
        "cloudflare": "cloudflare"
      };
      const logoSlug = logoAliases[provider2.toLowerCase()] || provider2.toLowerCase();
      return {
        id: String(model.id || ""),
        name: String(model.name || model.id || ""),
        description: String(model.description || "").slice(0, 500),
        context_length: Number(model.context_length || 0),
        pricing: model.pricing || {},
        architecture: model.architecture || {},
        supported_parameters: Array.isArray(model.supported_parameters) ? model.supported_parameters : [],
        provider: provider2,
        logo_url: `https://cdn.simpleicons.org/${encodeURIComponent({ xai: "xai", alibaba: "alibaba", zhipuai: "zhipu", "01ai": "01ai", nous: "nousresearch" }[logoSlug] || logoSlug)}`,
        logo_fallback_url: `https://models.dev/logos/labs/${encodeURIComponent(logoSlug)}.svg`,
        logo_domain: { "moonshot": "moonshot.ai", "bytedance": "bytedance.com", "01ai": "01.ai", "nous": "nousresearch.com", "deepseek": "deepseek.com", "arcee": "arcee.ai", "ibm": "ibm.com", "allenai": "allenai.org", "stepfun": "stepfun.com", "tencent": "tencent.com", "baidu": "baidu.com", "xiaomi": "mi.com", "reka": "reka.ai", "upstage": "upstage.ai", "liquid": "liquid.ai", "minimax": "minimax.io", "nvidia": "nvidia.com", "amazon": "amazon.com", "perplexity": "perplexity.ai", "cohere": "cohere.com", "microsoft": "microsoft.com", "ai21": "ai21.com", "groq": "groq.com", "cerebras": "cerebras.ai", "sambanova": "sambanova.ai", "deepinfra": "deepinfra.com", "fireworks": "fireworks.ai", "together": "together.ai", "cloudflare": "cloudflare.com" }[logoSlug] || ""
      };
    }).filter((model) => model.id) : [];
    openRouterCatalogCache = { models, at: Date.now() };
  }
  const [unavailableIds, verifiedIds] = await Promise.all([getTemporarilyUnavailableChatModelIds(), getVerifiedOpenRouterModelIds()]);
  return Response.json({ provider, default_model: defaultModel, models: orderedModels(openRouterCatalogCache.models, unavailableIds, verifiedIds), temporarily_unavailable_count: unavailableIds.size, verified_model_count: verifiedIds.size });
}

// scripts/scripts/adminAction-runtime.ts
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
    console.error("[adminAction] Unhandled function error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" }
    });
  }
});
