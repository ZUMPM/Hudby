// Generated from base44/functions/createCheckout/entry.ts by scripts/build-provider-functions.mjs. Do not edit by hand.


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

// hudby-virtual:hudby:runtime
var secrets = { get: (name) => Deno.env.get(name) };

// base44/shared/billing.ts
function dollarsToCents(dollars) {
  return Math.round(dollars * 100);
}
var FREQUENCIES = {
  one_time: { label: "One-time", billing_period: null },
  weekly: { label: "Weekly", billing_period: 7, discount: 5 },
  monthly: { label: "Monthly", billing_period: 30, discount: 10 },
  annual: { label: "Annual", billing_period: 365, discount: 15 }
};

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

// base44/shared/appOrigin.ts
var DEFAULT_APP_URL = "https://project-z6dxc.vercel.app";
function httpsOrigin(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}
function resolveAppOrigin(options) {
  const configuredOrigin = httpsOrigin(options.configuredAppUrl) || DEFAULT_APP_URL;
  const allowedOrigins = /* @__PURE__ */ new Set([DEFAULT_APP_URL, configuredOrigin]);
  for (const candidate of [options.origin, options.referer]) {
    const candidateOrigin = httpsOrigin(candidate);
    if (candidateOrigin && allowedOrigins.has(candidateOrigin)) {
      return candidateOrigin;
    }
  }
  return configuredOrigin;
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

// base44/functions/createCheckout/entry.ts
var WHOP_API = "https://api.whop.com/api/v1";
var PRODUCT_TITLE = "Hudby Refill";
function resolveAppUrl(req) {
  return resolveAppOrigin({
    origin: req.headers?.get?.("origin"),
    referer: req.headers?.get?.("referer"),
    configuredAppUrl: secrets.get("APP_URL")
  });
}
async function whopFetch(path, options = {}) {
  const apiKey = secrets.get("WHOP_API_KEY");
  if (!apiKey) throw new Error("WHOP_API_KEY not configured");
  const res = await fetch(`${WHOP_API}${path}`, {
    ...options,
    headers: {
      "Authorization": `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      ...options.headers
    },
    signal: AbortSignal.timeout(15e3)
  });
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { raw: text };
  }
  if (!res.ok) throw new Error(`Whop API ${res.status}: ${text.slice(0, 200)}`);
  return data;
}
async function getOrCreateProduct() {
  const accounts = await whopFetch("/accounts?first=2");
  if (accounts.data?.length !== 1) {
    throw new Error("Billing requires a Whop API key scoped to one account");
  }
  const accountId = accounts.data[0].id;
  const list = await whopFetch(`/products?account_id=${encodeURIComponent(accountId)}&first=100`);
  const existing = (list.data || []).find(
    (p) => p.title === PRODUCT_TITLE || p.name === PRODUCT_TITLE
  );
  if (existing) {
    if (Number(existing.global_affiliate_percentage) !== 50 || Number(existing.member_affiliate_percentage) !== 50) {
      try {
        const updated = await whopFetch(`/products/${existing.id}`, {
          method: "PATCH",
          body: JSON.stringify({
            global_affiliate_percentage: 50,
            member_affiliate_percentage: 50
          })
        });
        return updated;
      } catch {
      }
    }
    return existing;
  }
  const created = await whopFetch("/products", {
    method: "POST",
    body: JSON.stringify({
      title: PRODUCT_TITLE,
      description: "Credit top-up for Hudby \u2014 $1 = 1 credit",
      account_id: accountId,
      global_affiliate_percentage: 50,
      member_affiliate_percentage: 50
    })
  });
  return created;
}
async function findExistingPlan(productId, accountId, freqConfig, amountDollars) {
  try {
    const list = await whopFetch(`/plans?account_id=${encodeURIComponent(accountId)}&product_ids[]=${encodeURIComponent(productId)}&first=100`);
    const plans = list.data || [];
    const isRenewal = !!freqConfig.billing_period;
    return plans.find((p) => {
      const pProductId = p.product_id || p.product?.id;
      if (pProductId && pProductId !== productId) return false;
      const bp = p.billing_period ?? null;
      if (isRenewal) {
        return bp === freqConfig.billing_period && Number(p.renewal_price) === Math.round(amountDollars * (1 - (freqConfig.discount || 0) / 100) * 100) / 100 && Number(p.strike_through_renewal_price) === amountDollars && Number(p.metadata?.credit_cents || 0) === dollarsToCents(amountDollars);
      }
      return bp === null && Number(p.initial_price) === amountDollars;
    });
  } catch {
    return null;
  }
}
async function entry_default(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
    await requireMfaForRequest(user.id, req);
    if (typeof user.email !== "string" || !user.email.trim()) {
      return Response.json({ error: "Your Hudby account must have a verified email before checkout." }, { status: 400 });
    }
    try {
      await checkRpm(base44, user.id);
    } catch (e) {
      if (e.code === "rate_limit") return Response.json({ error: e.message, code: "rate_limit" }, { status: 429 });
      throw e;
    }
    const body = await req.json();
    const amountDollars = parseFloat(body.amount);
    const frequency = body.frequency || "one_time";
    const APP_URL = resolveAppUrl(req);
    if (isNaN(amountDollars) || amountDollars < 5 || amountDollars > 2e3) {
      return Response.json({ error: "Amount must be between $5 and $2,000" }, { status: 400 });
    }
    const freqConfig = FREQUENCIES[frequency];
    if (!freqConfig) {
      return Response.json({ error: "Invalid billing frequency" }, { status: 400 });
    }
    const creditCents = dollarsToCents(amountDollars);
    const discountRate = freqConfig.discount || 0;
    const chargedAmountDollars = Math.round(amountDollars * (1 - discountRate / 100) * 100) / 100;
    const amountCents = dollarsToCents(chargedAmountDollars);
    const product = await getOrCreateProduct();
    const productId = product.id;
    const accountId = product.company_id || product.account?.id;
    const existingPlan = await findExistingPlan(productId, accountId, freqConfig, amountDollars);
    let checkoutConfigPayload;
    let planId;
    if (existingPlan) {
      planId = existingPlan.id;
      checkoutConfigPayload = {
        plan_id: planId,
        account_id: accountId,
        mode: "payment",
        metadata: {
          user_id: user.id,
          email: user.email,
          amount_cents: String(amountCents),
          credit_cents: String(creditCents),
          frequency
        },
        redirect_url: `${APP_URL}/billing?status=success`
      };
    } else {
      const planTitle = freqConfig.billing_period ? `Hudby ${freqConfig.label} $${amountDollars.toFixed(2)}` : `Hudby $${amountDollars.toFixed(2)}`;
      checkoutConfigPayload = {
        plan: {
          company_id: accountId,
          product_id: productId,
          currency: "usd",
          plan_type: freqConfig.billing_period ? "renewal" : "one_time",
          title: planTitle,
          force_create_new_plan: true,
          // Hide from the public store page — these are private checkout links.
          visibility: "hidden",
          // For renewal plans: initial_price=0 so the customer only pays the
          // renewal_price at checkout (not initial + first renewal = 2×).
          // For one-time plans: initial_price is the full charge.
          ...freqConfig.billing_period ? { billing_period: freqConfig.billing_period, renewal_price: chargedAmountDollars, strike_through_renewal_price: amountDollars, initial_price: 0, metadata: { credit_cents: String(creditCents), discount_percent: String(discountRate) } } : { initial_price: amountDollars }
        },
        mode: "payment",
        metadata: {
          user_id: user.id,
          email: user.email,
          amount_cents: String(amountCents),
          credit_cents: String(creditCents),
          frequency
        },
        redirect_url: `${APP_URL}/billing?status=success`
      };
    }
    const checkoutConfig = await whopFetch("/checkout_configurations", {
      method: "POST",
      body: JSON.stringify(checkoutConfigPayload)
    });
    const checkoutUrlRaw = checkoutConfig.purchase_url || checkoutConfig.url || checkoutConfig.checkout_url;
    if (!checkoutUrlRaw) {
      throw new Error("Whop did not return a checkout URL");
    }
    const checkoutUrlObj = new URL(checkoutUrlRaw);
    checkoutUrlObj.searchParams.set("email", user.email);
    checkoutUrlObj.searchParams.set("email.disabled", "1");
    const checkoutUrl = checkoutUrlObj.toString();
    if (!planId) {
      planId = checkoutConfig.plan?.id || checkoutConfig.plan_id || "";
    }
    const payment = await base44.asServiceRole.entities.Payment.create({
      user_id: user.id,
      amount_cents: amountCents,
      credit_cents: creditCents,
      status: "pending",
      provider: "whop",
      checkout_url: checkoutUrl,
      provider_order_id: checkoutConfig.id,
      idempotency_key: `${user.id}-${amountCents}-${frequency}-${Date.now()}`,
      metadata: { frequency, plan_id: planId }
    });
    return Response.json({
      checkout_url: checkoutUrl,
      checkout_session_id: checkoutConfig.id,
      payment_id: payment.id,
      amount_cents: amountCents,
      credit_cents: creditCents,
      frequency,
      plan_id: planId,
      customer_email: user.email
    });
  } catch (error) {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
    return Response.json({ error: error?.message || "Request failed.", ...error?.code ? { code: error.code } : {} }, { status });
  }
}

// scripts/scripts/createCheckout-runtime.ts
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
    console.error("[createCheckout] Unhandled function error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" }
    });
  }
});
