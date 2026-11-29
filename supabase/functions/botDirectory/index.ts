// Generated from base44/functions/botDirectory/entry.ts by scripts/build-provider-functions.mjs. Do not edit by hand.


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

// base44/shared/botUtils.ts
var PUBLIC_BOT_FIELDS = [
  "id",
  "name",
  "description",
  "image_url",
  "model_id",
  "model_name",
  "language",
  "visibility",
  "connector_ids",
  "upvotes",
  "downvotes",
  "chat_count",
  "created_date",
  "updated_date",
  "created_by_id"
];
function validateBotData(data) {
  if (!data.name?.trim()) return "Bot name is required";
  return null;
}
function toPublicBot(bot) {
  const out = {};
  for (const f of PUBLIC_BOT_FIELDS) {
    if (bot[f] !== void 0) out[f] = bot[f];
  }
  return out;
}

// base44/shared/rateLimiter.ts
var LIMITS = {
  perUserConcurrency: 2,
  perUserRpm: 10,
  global: {
    "deepseek-flash": 200,
    "deepseek-v4-pro": 80
  }
};
var RPM_WINDOW_MS = 6e4;
var RateLimitError = class extends Error {
  code;
  status;
  constructor(code, message, status = 429) {
    super(message);
    this.code = code;
    this.status = status;
  }
};
var nowIso = () => (/* @__PURE__ */ new Date()).toISOString();
async function checkRpm(base44, userId) {
  const scope = `rpm:${userId}`;
  const winStart = new Date(Date.now() - RPM_WINDOW_MS).toISOString();
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope, window_start: { $lt: winStart } },
    { $set: { count: 0, window_start: nowIso() } }
  ).catch(() => {
  });
  await base44.asServiceRole.entities.RateLimitState.updateMany(
    { scope },
    { $inc: { count: 1 } }
  ).catch(() => {
  });
  const page = await base44.asServiceRole.entities.RateLimitState.filter(
    { scope },
    { limit: 1, fields: ["count"] }
  ).catch(() => ({ items: [] }));
  const state = page.items?.[0];
  if (!state) {
    await base44.asServiceRole.entities.RateLimitState.create({
      scope,
      active: 0,
      waiting: 0,
      count: 1,
      window_start: nowIso(),
      updated_at: nowIso()
    }).catch(() => {
    });
    return;
  }
  if ((state.count ?? 0) > LIMITS.perUserRpm) {
    await base44.asServiceRole.entities.RateLimitState.updateMany(
      { scope },
      { $inc: { count: -1 } }
    ).catch(() => {
    });
    throw new RateLimitError(
      "rate_limit",
      `You've reached the limit of ${LIMITS.perUserRpm} requests per minute. Please wait a moment and try again.`
    );
  }
}

// base44/functions/botDirectory/entry.ts
var PUBLIC_FIELDS = ["name", "description", "image_url", "model_id", "model_name", "language", "connector_ids", "upvotes", "downvotes", "chat_count", "created_date"];
function periodStart(period) {
  if (period === "today") {
    const d = /* @__PURE__ */ new Date();
    d.setHours(0, 0, 0, 0);
    return d.toISOString();
  }
  if (period === "week") {
    return new Date(Date.now() - 7 * 24 * 60 * 60 * 1e3).toISOString();
  }
  return null;
}
async function attachVotes(base44, userId, bots) {
  if (!bots.length) return bots;
  const votePage = await base44.asServiceRole.entities.BotVote.filter(
    { bot_id: { $in: bots.map((b) => b.id) }, user_id: userId },
    { limit: 200, fields: ["bot_id", "vote"] }
  );
  const map = {};
  (votePage.items || []).forEach((v) => {
    map[v.bot_id] = v.vote;
  });
  return bots.map((b) => ({ ...b, my_vote: map[b.id] || null }));
}
async function entry_default(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    await requireMfaForRequest(user.id, req);
    const body = await req.json().catch(() => ({}));
    const { action } = body;
    if (action === "discover") {
      const search = String(body.search || "").trim().slice(0, 100);
      const period = ["all", "week", "today"].includes(body.period) ? body.period : "all";
      const limit = Math.min(Math.max(Number(body.limit) || 24, 1), 50);
      const cursor = typeof body.cursor === "string" && body.cursor.length <= 4096 ? body.cursor : null;
      if (period === "today" || period === "week") {
        const start = periodStart(period);
        const agg = await base44.asServiceRole.entities.BotVote.aggregate({
          query: { vote: "up", created_date: { $gte: start } },
          groupBy: "bot_id",
          sort: "-count",
          limit: 200
        });
        const ranked = (agg.rows || []).map((r) => ({ id: r.bot_id, likes: r.count }));
        if (!ranked.length) return Response.json({ bots: [], next_cursor: null, has_more: false });
        const page2 = await base44.asServiceRole.entities.Bot.filter(
          { id: { $in: ranked.map((r) => r.id) }, visibility: "public", approval_status: "approved" },
          { limit: 200, fields: [...PUBLIC_FIELDS, "user_id"] }
        );
        let bots2 = (page2.items || []).map((b) => {
          const pub = toPublicBot(b);
          pub.is_owner = b.user_id === user.id;
          pub.period_likes = ranked.find((r) => r.id === b.id)?.likes || 0;
          return pub;
        });
        if (search) {
          const q = search.toLowerCase();
          bots2 = bots2.filter((b) => String(b.name || "").toLowerCase().includes(q) || String(b.description || "").toLowerCase().includes(q));
        }
        bots2.sort((a, b) => (b.period_likes || 0) - (a.period_likes || 0) || String(a.id).localeCompare(String(b.id)));
        const offsetMatch = cursor?.match(/^period:(\d+)$/);
        const offset = offsetMatch ? Math.min(Math.max(Number(offsetMatch[1]) || 0, 0), 200) : 0;
        const pageBots = bots2.slice(offset, offset + limit);
        const nextOffset = offset + pageBots.length;
        return Response.json({
          bots: await attachVotes(base44, user.id, pageBots),
          next_cursor: nextOffset < Math.min(bots2.length, 200) ? `period:${nextOffset}` : null,
          has_more: nextOffset < Math.min(bots2.length, 200)
        });
      }
      const query = { visibility: "public", approval_status: "approved" };
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        query.$or = [
          { name: { $regex: escaped, $options: "i" } },
          { description: { $regex: escaped, $options: "i" } }
        ];
      }
      const page = await base44.asServiceRole.entities.Bot.filter(
        query,
        { sort: "-upvotes", limit, ...cursor ? { cursor } : {}, fields: [...PUBLIC_FIELDS, "user_id"] }
      );
      const bots = (page.items || []).map((b) => {
        const pub = toPublicBot(b);
        pub.is_owner = b.user_id === user.id;
        return pub;
      });
      return Response.json({
        bots: await attachVotes(base44, user.id, bots),
        next_cursor: page.next_cursor || null,
        has_more: Boolean(page.has_more)
      });
    }
    if (action === "my") {
      const search = String(body.search || "").trim().slice(0, 100);
      const limit = Math.min(Math.max(Number(body.limit) || 24, 1), 50);
      const cursor = typeof body.cursor === "string" && body.cursor.length <= 4096 ? body.cursor : null;
      const query = { user_id: user.id };
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        query.$or = [
          { name: { $regex: escaped, $options: "i" } },
          { description: { $regex: escaped, $options: "i" } }
        ];
      }
      const page = await base44.asServiceRole.entities.Bot.filter(
        query,
        { sort: "-created_date", limit, ...cursor ? { cursor } : {}, fields: [...PUBLIC_FIELDS, "user_id", "visibility", "approval_status"] }
      );
      const bots = (page.items || []).map((b) => ({ ...toPublicBot(b), is_owner: true }));
      return Response.json({ bots, next_cursor: page.next_cursor || null, has_more: Boolean(page.has_more) });
    }
    if (action === "liked") {
      const search = String(body.search || "").trim().slice(0, 100);
      const limit = Math.min(Math.max(Number(body.limit) || 24, 1), 50);
      const cursor = typeof body.cursor === "string" && body.cursor.length <= 4096 ? body.cursor : null;
      const votePage = await base44.asServiceRole.entities.BotVote.filter(
        { user_id: user.id, vote: "up" },
        { sort: "-created_date", limit, ...cursor ? { cursor } : {}, fields: ["bot_id"] }
      );
      const ids = (votePage.items || []).map((v) => v.bot_id);
      if (!ids.length) {
        return Response.json({ bots: [], next_cursor: votePage.next_cursor || null, has_more: Boolean(votePage.has_more) });
      }
      const query = { id: { $in: ids }, visibility: "public", approval_status: "approved" };
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        query.$or = [
          { name: { $regex: escaped, $options: "i" } },
          { description: { $regex: escaped, $options: "i" } }
        ];
      }
      const page = await base44.asServiceRole.entities.Bot.filter(
        query,
        { limit, fields: [...PUBLIC_FIELDS, "user_id"] }
      );
      const order = new Map(ids.map((id, i) => [id, i]));
      const bots = (page.items || []).map((b) => ({
        ...toPublicBot(b),
        is_owner: b.user_id === user.id,
        my_vote: "up"
      })).sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999));
      return Response.json({
        bots,
        next_cursor: votePage.next_cursor || null,
        has_more: Boolean(votePage.has_more)
      });
    }
    if (action === "get") {
      const { bot_id } = body;
      if (!bot_id) return Response.json({ error: "bot_id is required" }, { status: 400 });
      const page = await base44.asServiceRole.entities.Bot.filter({ id: bot_id }, { limit: 1 });
      const bot = page.items?.[0];
      if (!bot) return Response.json({ error: "Bot not found" }, { status: 404 });
      const isOwner = bot.user_id === user.id;
      if (bot.visibility !== "public" && !isOwner && user.role !== "admin") {
        return Response.json({ error: "Bot not found" }, { status: 404 });
      }
      const data = isOwner || user.role === "admin" ? bot : toPublicBot(bot);
      const votePage = await base44.asServiceRole.entities.BotVote.filter(
        { bot_id, user_id: user.id },
        { limit: 1, fields: ["vote"] }
      );
      data.my_vote = votePage.items?.[0]?.vote || null;
      return Response.json({ bot: data });
    }
    if (action === "save") {
      try {
        await checkRpm(base44, user.id);
      } catch (e) {
        if (e.code === "rate_limit") return Response.json({ error: e.message, code: "rate_limit" }, { status: 429 });
        throw e;
      }
      const error = validateBotData(body);
      if (error) return Response.json({ error }, { status: 400 });
      const bot_id = body.bot_id;
      const payload = {
        name: body.name.trim(),
        description: String(body.description || "").trim().slice(0, 100).split(/\s+/).filter(Boolean).slice(0, 12).join(" "),
        image_url: body.image_url || "",
        model_id: body.model_id || "",
        model_name: body.model_name || "",
        visibility: body.visibility === "public" ? "public" : "private",
        identity_role: body.identity_role || "",
        primary_purpose: body.primary_purpose || "",
        key_responsibilities: body.key_responsibilities || "",
        preferred_workflow: body.preferred_workflow || "",
        response_style: body.response_style || "",
        output_format: body.output_format || "",
        rules_limitations: body.rules_limitations || "",
        additional_instructions: body.additional_instructions || "",
        good_examples: body.good_examples || "",
        things_to_avoid: body.things_to_avoid || "",
        ambiguous_handling: body.ambiguous_handling || "",
        follow_up_questions: body.follow_up_questions || "",
        main_instructions: body.main_instructions || "",
        knowledge_docs: Array.isArray(body.knowledge_docs) ? body.knowledge_docs : [],
        knowledge_links: Array.isArray(body.knowledge_links) ? body.knowledge_links : [],
        language: body.language || "",
        connector_ids: Array.isArray(body.connector_ids) ? body.connector_ids : []
      };
      if (bot_id) {
        const page = await base44.asServiceRole.entities.Bot.filter({ id: bot_id }, { limit: 1 });
        const bot = page.items?.[0];
        if (!bot) return Response.json({ error: "Bot not found" }, { status: 404 });
        if (bot.user_id !== user.id && user.role !== "admin") {
          return Response.json({ error: "Forbidden" }, { status: 403 });
        }
        if (payload.visibility === "public") {
          payload.approval_status = "pending";
        } else if (payload.visibility === "private") {
          payload.approval_status = "approved";
        }
        await base44.asServiceRole.entities.Bot.update(bot_id, payload);
        return Response.json({ success: true, bot_id });
      } else {
        const approval_status = payload.visibility === "public" ? "pending" : "approved";
        const created = await base44.asServiceRole.entities.Bot.create({
          ...payload,
          user_id: user.id,
          upvotes: 0,
          downvotes: 0,
          chat_count: 0,
          approval_status
        });
        return Response.json({ success: true, bot_id: created.id });
      }
    }
    if (action === "delete") {
      const { bot_id } = body;
      if (!bot_id) return Response.json({ error: "bot_id is required" }, { status: 400 });
      const page = await base44.asServiceRole.entities.Bot.filter({ id: bot_id }, { limit: 1 });
      const bot = page.items?.[0];
      if (!bot) return Response.json({ error: "Bot not found" }, { status: 404 });
      if (bot.user_id !== user.id && user.role !== "admin") {
        return Response.json({ error: "Forbidden" }, { status: 403 });
      }
      await base44.asServiceRole.entities.Bot.delete(bot_id);
      await base44.asServiceRole.entities.BotVote.deleteMany({ bot_id });
      await base44.asServiceRole.entities.BotChat.deleteMany({ bot_id });
      return Response.json({ success: true });
    }
    return Response.json({ error: "Unknown action" }, { status: 400 });
  } catch (error) {
    const accountError = accountAccessErrorResponse(error);
    if (accountError) return accountError;
    return Response.json({ error: error.message }, { status: 500 });
  }
}

// scripts/scripts/botDirectory-runtime.ts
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
    console.error("[botDirectory] Unhandled function error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" }
    });
  }
});
