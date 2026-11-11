// Generated from base44/functions/adminAction/entry.ts by scripts/build-provider-functions.mjs. Do not edit by hand.


// hudby-virtual:hudby:base44-sdk
import { createClient as createSupabase } from "https://esm.sh/@supabase/supabase-js@2";
import { createClient as createShim } from "npm:@staticbot/base44-supabase-shim";
var config = { "schemaPrefix": "public", "entityMap": { "Bot": { "table": "bots", "schema": "public" }, "ApiKey": { "table": "api_keys", "schema": "public" }, "Wallet": { "table": "wallets", "schema": "public" }, "BotChat": { "table": "bot_chats", "schema": "public" }, "BotVote": { "table": "bot_votes", "schema": "public" }, "Message": { "table": "messages", "schema": "public" }, "Payment": { "table": "payments", "schema": "public" }, "Pricing": { "table": "pricings", "schema": "public" }, "AuditLog": { "table": "audit_logs", "schema": "public" }, "CodeTask": { "table": "code_tasks", "schema": "public" }, "OAuthApp": { "table": "oauth_apps", "schema": "public" }, "ApiRequest": { "table": "api_requests", "schema": "public" }, "CodeProject": { "table": "code_projects", "schema": "public" }, "LinkProject": { "table": "link_projects", "schema": "public" }, "Transaction": { "table": "transactions", "schema": "public" }, "UsageRecord": { "table": "usage_records", "schema": "public" }, "Conversation": { "table": "conversations", "schema": "public" }, "OAuthSession": { "table": "oauth_sessions", "schema": "public" }, "TopUpProduct": { "table": "top_up_products", "schema": "public" }, "UserSettings": { "table": "user_settingses", "schema": "public" }, "AffiliateLink": { "table": "affiliate_links", "schema": "public" }, "KnowledgeFile": { "table": "knowledge_files", "schema": "public" }, "ProviderAudit": { "table": "provider_audits", "schema": "public" }, "AffiliateClick": { "table": "affiliate_clicks", "schema": "public" }, "RateLimitState": { "table": "rate_limit_states", "schema": "public" }, "AffiliateConfig": { "table": "affiliate_configs", "schema": "public" }, "AffiliateSignup": { "table": "affiliate_signups", "schema": "public" }, "PlatformSettings": { "table": "platform_settingses", "schema": "public" }, "ConnectorConnection": { "table": "connector_connections", "schema": "public" }, "ConnectorCredentials": { "table": "connector_credentialses", "schema": "public" } }, "integrations": { "invokeLlmFunction": "staticbot-llm-relay", "extractDataFunction": "staticbot-llm-relay", "generateImageFunction": "staticbot-image-relay", "defaultBucket": "public_base44_assets", "privateBucket": "public_base44_assets_private", "signFileFunction": "staticbot-file-signer" } };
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

// hudby-virtual:hudby:base44-runtime
var secrets = { get: (name) => Deno.env.get(name) };

// base44/functions/adminAction/entry.ts
async function entry_default(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    const body = await req.json().catch(() => ({}));
    const action = body.action;
    if (action === "self_export_data") return await exportUserData(base44, user.id);
    if (action === "self_check_subscriptions") return await checkSubscriptions(base44, user.id);
    if (action === "self_delete_data") return await deleteUserData(base44, user.id);
    if (action === "get_ai_provider_config") return await getAIProviderConfig(base44);
    if (user.role !== "admin") return Response.json({ error: "Admin access required" }, { status: 403 });
    switch (action) {
      case "list_users":
        return await listUsers(base44, body);
      case "update_role":
        return await updateRole(base44, body, user);
      case "toggle_deleted":
        return await toggleDeleted(base44, body);
      case "delete_user_data":
        return await deleteUserData(base44, body.user_id);
      case "export_user_data":
        return await exportUserData(base44, body.user_id);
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
    return Response.json({ error: error.message }, { status: 500 });
  }
}
async function listUsers(base44, body) {
  const users = await base44.asServiceRole.entities.User.list();
  const userList = Array.isArray(users) ? users : users.items || [];
  const search = (body?.search || "").trim().toLowerCase();
  let filtered = userList;
  if (search) {
    filtered = userList.filter(
      (u) => String(u.id || "").toLowerCase().includes(search) || String(u.email || "").toLowerCase().includes(search) || String(u.full_name || "").toLowerCase().includes(search)
    );
  }
  const total = filtered.length;
  const page = Math.max(1, parseInt(body?.page) || 1);
  const perPage = Math.min(parseInt(body?.per_page) || 20, 100);
  const startIdx = (page - 1) * perPage;
  const pageUsers = filtered.slice(startIdx, startIdx + perPage);
  const walletPage = await base44.asServiceRole.entities.Wallet.filter({}, { limit: 500 });
  const wallets = walletPage.items || [];
  const bal = /* @__PURE__ */ new Map();
  for (const w of wallets) bal.set(w.user_id, w.balance || 0);
  return Response.json({
    users: pageUsers.map((u) => ({
      id: u.id,
      email: u.email,
      full_name: u.full_name,
      role: u.role,
      created_date: u.created_date,
      balance: bal.get(u.id) || 0,
      deleted: !!u.deleted
    })),
    total,
    page,
    per_page: perPage,
    total_pages: Math.ceil(total / perPage)
  });
}
async function updateRole(base44, body, adminUser) {
  const { user_id, role } = body;
  if (!user_id) return Response.json({ error: "user_id is required" }, { status: 400 });
  if (!["admin", "user", "high_risk", "banned"].includes(role))
    return Response.json({ error: "Invalid role" }, { status: 400 });
  if (user_id === adminUser.id && role !== "admin")
    return Response.json({ error: "You cannot remove your own admin role" }, { status: 400 });
  await base44.asServiceRole.entities.User.update(user_id, { role });
  return Response.json({ success: true, user_id, role });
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
async function deleteUserData(base44, userId) {
  const ops = [
    base44.asServiceRole.entities.Conversation.deleteMany({ created_by_id: userId }),
    base44.asServiceRole.entities.Message.deleteMany({ created_by_id: userId }),
    base44.asServiceRole.entities.Bot.deleteMany({ user_id: userId }),
    base44.asServiceRole.entities.BotVote.deleteMany({ user_id: userId }),
    base44.asServiceRole.entities.CodeProject.deleteMany({ created_by_id: userId }),
    base44.asServiceRole.entities.CodeTask.deleteMany({ user_id: userId }),
    base44.asServiceRole.entities.ApiKey.deleteMany({ created_by_id: userId }),
    base44.asServiceRole.entities.ConnectorConnection.deleteMany({ user_id: userId }),
    base44.asServiceRole.entities.UserSettings.deleteMany({ created_by_id: userId }),
    base44.asServiceRole.entities.AffiliateLink.deleteMany({ user_id: userId }),
    base44.asServiceRole.entities.AffiliateClick.deleteMany({ affiliate_user_id: userId }),
    base44.asServiceRole.entities.AffiliateSignup.deleteMany({ affiliate_user_id: userId })
  ];
  await Promise.all(ops).catch(() => {
  });
  try {
    await base44.asServiceRole.entities.User.update(userId, { deleted: true });
  } catch {
  }
  return Response.json({ success: true, user_id: userId, message: "Personal data deleted. Account marked as deleted. Payment and usage records retained." });
}
async function toggleDeleted(base44, body) {
  const { user_id, deleted } = body;
  if (!user_id) return Response.json({ error: "user_id is required" }, { status: 400 });
  if (typeof deleted !== "boolean") return Response.json({ error: "deleted (boolean) is required" }, { status: 400 });
  await base44.asServiceRole.entities.User.update(user_id, { deleted });
  return Response.json({ success: true, user_id, deleted });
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
  return Response.json({ has_active_subscriptions: recurring.length > 0, subscriptions: recurring });
}
async function getSettings(base44) {
  const page = await base44.asServiceRole.entities.PlatformSettings.filter({}, { limit: 1 });
  const settings = page.items?.[0];
  return Response.json({
    payment_multiplier: settings?.payment_multiplier ?? 10,
    maintenance_mode: settings?.maintenance_mode ?? false,
    maintenance_message: settings?.maintenance_message || "",
    ai_provider: settings?.ai_provider === "openrouter" ? "openrouter" : "deepseek",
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
  if (body.ai_provider !== void 0) {
    if (!["deepseek", "openrouter"].includes(body.ai_provider))
      return Response.json({ error: "ai_provider must be deepseek or openrouter" }, { status: 400 });
    updates.ai_provider = body.ai_provider;
  }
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
      ai_provider: updates.ai_provider || "deepseek",
      openrouter_default_model: updates.openrouter_default_model || "openrouter/auto"
    });
  }
  return Response.json({ success: true, ...updates });
}
var openRouterCatalogCache = null;
async function getAIProviderConfig(base44) {
  const page = await base44.asServiceRole.entities.PlatformSettings.filter({}, { limit: 1 });
  const settings = page.items?.[0] || {};
  const provider = settings.ai_provider === "openrouter" ? "openrouter" : "deepseek";
  const defaultModel = settings.openrouter_default_model || "openrouter/auto";
  if (provider !== "openrouter") {
    return Response.json({ provider, default_model: "hudby-flash", models: [
      { id: "hudby-flash", name: "Flash", provider: "DeepSeek" },
      { id: "hudby-pro", name: "Pro", provider: "DeepSeek" }
    ] });
  }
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
  const isRemovedHudbyBetaModel = (model) => {
    const identity = `${model?.id || ""} ${model?.name || ""} ${model?.description || ""}`.toLowerCase().replace(/[^a-z0-9]+/g, " ");
    return identity.includes("body builder beta") || identity.includes("auto router beta");
  };
  const orderedModels = (catalog) => {
    const freeRouter = catalog.find((model) => model.id === "openrouter/free") || { id: "openrouter/free", name: "Hudby Free", description: "OpenRouter Free model router.", context_length: 0, pricing: { prompt: "0", completion: "0" }, architecture: {}, supported_parameters: ["tools", "response_format"], provider: "Hudby", featured: true };
    const rest = catalog.filter((model) => !["openrouter/free", "openrouter/auto", "openrouter/auto-code"].includes(model.id) && !isRemovedHudbyBetaModel(model));
    return [
      ...freeRouter ? [{ ...freeRouter, name: "Hudby Free", description: "OpenRouter Free model router. Requests use the existing shared queue.", featured: true, provider: "Hudby" }] : [],
      auto,
      autoCode,
      ...rest
    ];
  };
  if (!openRouterCatalogCache || Date.now() - openRouterCatalogCache.at > 15 * 60 * 1e3) {
    const response = await fetch("https://openrouter.ai/api/v1/models?endpoints=%2Fapi%2Fv1%2Fchat%2Fcompletions&output_modalities=text", {
      headers: { Authorization: `Bearer ${key}`, "HTTP-Referer": "https://hudby.io", "X-Title": "Hudby" },
      signal: AbortSignal.timeout(2e4)
    });
    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).slice(0, 300);
      const cached = openRouterCatalogCache?.models || [];
      return Response.json({
        provider,
        default_model: defaultModel,
        models: orderedModels(cached),
        error: `OpenRouter catalogue refresh failed (${response.status}); using the last available list.`,
        detail
      });
    }
    const payload = await response.json();
    const models = Array.isArray(payload?.data) ? payload.data.filter((model) => {
      const outputs = model?.architecture?.output_modalities;
      return !Array.isArray(outputs) || outputs.includes("text");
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
  return Response.json({ provider, default_model: defaultModel, models: orderedModels(openRouterCatalogCache.models) });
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
