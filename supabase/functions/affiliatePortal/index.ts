// Generated from base44/functions/affiliatePortal/entry.ts by scripts/build-provider-functions.mjs. Do not edit by hand.


// hudby-virtual:hudby:runtime
var secrets = { get: (name) => Deno.env.get(name) };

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

// base44/functions/affiliatePortal/entry.ts
var WHOP_API = "https://api.whop.com/api/v1";
var WHOP_OAUTH = "https://api.whop.com/oauth";
async function whopGet(path, token) {
  const res = await fetch(path.startsWith("http") ? path : `${WHOP_API}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15e3)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || data?.message || `Whop ${res.status}`);
  return data;
}
async function whopPost(path, token, body) {
  const res = await fetch(path.startsWith("http") ? path : `${WHOP_API}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15e3)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || data?.message || `Whop ${res.status}`);
  return data;
}
var asArray = (r) => Array.isArray(r) ? r : r?.data || [];
function randomCode(len = 6) {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}
async function detectCountryCode(req) {
  const h = req.headers;
  const fromHeader = h.get("cf-ipcountry") || h.get("x-vercel-ip-country") || h.get("x-country-code") || h.get("x-geo-country-code") || h.get("x-geo-country") || "";
  if (fromHeader && /^[A-Za-z]{2}$/.test(fromHeader)) return fromHeader.toUpperCase();
  const ip = getClientIp(req);
  if (ip && ip !== "::1" && !ip.startsWith("127.") && !ip.startsWith("10.") && !ip.startsWith("192.168.")) {
    try {
      const r = await fetch(`https://ipapi.co/${ip}/json/`, { signal: AbortSignal.timeout(4e3) });
      if (r.ok) {
        const j = await r.json();
        if (j && j.country_code && /^[A-Za-z]{2}$/.test(j.country_code)) return j.country_code.toUpperCase();
      }
    } catch {
    }
  }
  return "";
}
function detectDevice(ua) {
  if (/tablet|ipad/i.test(ua)) return "tablet";
  if (/mobi|android|iphone|ipod/i.test(ua)) return "mobile";
  return "desktop";
}
function getClientIp(req) {
  const h = req.headers;
  const cf = h.get("cf-connecting-ip");
  if (cf && cf.trim()) return cf.trim();
  const real = h.get("x-real-ip");
  if (real && real.trim()) return real.trim();
  const xff = h.get("x-forwarded-for") || "";
  const parts = xff.split(",").map((s) => s.trim()).filter(Boolean);
  if (parts.length) return parts[parts.length - 1];
  return "unknown";
}
function b64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
async function sha256B64url(str) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return b64url(new Uint8Array(hash));
}
async function getValidWhopToken(base44, userId) {
  const page = await base44.asServiceRole.entities.OAuthSession.filter(
    { provider_id: "whop_affiliate", user_id: userId, status: "completed" },
    { limit: 1, sort: "-updated_date" }
  );
  const session = page.items?.[0];
  if (!session?.auth_metadata?.access_token) return null;
  const meta = session.auth_metadata;
  const expiresAt = (meta.obtained_at || 0) + (meta.expires_in || 3600) * 1e3;
  if (Date.now() < expiresAt - 5 * 60 * 1e3) return meta.access_token;
  if (!meta.refresh_token) return null;
  const clientId = secrets.get("WHOP_OAUTH_CLIENT_ID");
  const clientSecret = secrets.get("WHOP_OAUTH_CLIENT_SECRET");
  if (!clientId || !clientSecret) return null;
  try {
    const tokenRes = await fetch(`${WHOP_OAUTH}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grant_type: "refresh_token", refresh_token: meta.refresh_token, client_id: clientId, client_secret: clientSecret }),
      signal: AbortSignal.timeout(15e3)
    });
    const tokens = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokens.access_token) {
      await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: "expired" });
      return null;
    }
    await base44.asServiceRole.entities.OAuthSession.update(session.id, {
      auth_metadata: { ...tokens, obtained_at: Date.now() },
      expires_at: new Date(Date.now() + (tokens.expires_in || 3600) * 1e3).toISOString()
    });
    return tokens.access_token;
  } catch {
    return null;
  }
}
async function checkOAuthRateLimit(base44, ip) {
  const scope = `whopoauth:${ip}`;
  try {
    const rlPage = await base44.asServiceRole.entities.RateLimitState.filter({ scope }, { limit: 1 });
    const rl = rlPage.items?.[0];
    const now = Date.now();
    const windowMs = 6e4;
    if (rl && rl.window_start && new Date(rl.window_start).getTime() + windowMs > now) {
      if ((rl.count || 0) >= 10) return false;
      await base44.asServiceRole.entities.RateLimitState.update(rl.id, { $inc: { count: 1 } });
    } else {
      if (rl) {
        await base44.asServiceRole.entities.RateLimitState.update(rl.id, { count: 1, window_start: new Date(now).toISOString() });
      } else {
        await base44.asServiceRole.entities.RateLimitState.create({ scope, count: 1, window_start: new Date(now).toISOString() });
      }
    }
    return true;
  } catch {
    return true;
  }
}
async function entry_default(req) {
  try {
    const body = await req.json();
    const { action } = body;
    if (action === "get_config") {
      return Response.json({ client_id: secrets.get("WHOP_OAUTH_CLIENT_ID") || "" });
    }
    if (action === "start_oauth") {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
      await requireMfaForRequest(user.id, req);
      const clientId = secrets.get("WHOP_OAUTH_CLIENT_ID");
      if (!clientId) return Response.json({ error: "Affiliate OAuth is not configured." }, { status: 500 });
      const codeVerifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
      const codeChallenge = await sha256B64url(codeVerifier);
      const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
      const nonce = b64url(crypto.getRandomValues(new Uint8Array(16)));
      const redirectUri = body.redirect_uri || `${new URL(req.url).origin}/affiliate`;
      try {
        const parsed = new URL(redirectUri);
        const isLocalhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
        if (parsed.protocol !== "https:" && !(isLocalhost && parsed.protocol === "http:") || !parsed.pathname.endsWith("/affiliate")) {
          return Response.json({ error: "Invalid redirect URI." }, { status: 400 });
        }
      } catch {
        return Response.json({ error: "Invalid redirect URI." }, { status: 400 });
      }
      await base44.asServiceRole.entities.OAuthSession.create({
        user_id: user.id,
        provider_id: "whop_affiliate",
        state,
        nonce,
        code_verifier: codeVerifier,
        code_challenge: codeChallenge,
        redirect_uri: redirectUri,
        status: "pending",
        expires_at: new Date(Date.now() + 10 * 60 * 1e3).toISOString()
      });
      const params = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: "openid profile email",
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: "S256"
      });
      return Response.json({ authorize_url: `${WHOP_OAUTH}/authorize?${params}` });
    }
    if (action === "exchange_code") {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
      await requireMfaForRequest(user.id, req);
      const ip = getClientIp(req);
      if (!await checkOAuthRateLimit(base44, ip)) {
        return Response.json({ error: "Too many requests. Please try again later." }, { status: 429 });
      }
      const { code, state } = body;
      if (!code || !state) return Response.json({ error: "Missing code or state." }, { status: 400 });
      const sessionPage = await base44.asServiceRole.entities.OAuthSession.filter(
        { provider_id: "whop_affiliate", state, status: "pending" },
        { limit: 1 }
      );
      const session = sessionPage.items?.[0];
      if (!session) return Response.json({ error: "Invalid or expired OAuth session." }, { status: 400 });
      if (session.user_id !== user.id) return Response.json({ error: "OAuth session mismatch." }, { status: 403 });
      if (session.expires_at && new Date(session.expires_at).getTime() < Date.now()) {
        await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: "expired" });
        return Response.json({ error: "OAuth session expired. Please try again." }, { status: 400 });
      }
      const clientId = secrets.get("WHOP_OAUTH_CLIENT_ID");
      const clientSecret = secrets.get("WHOP_OAUTH_CLIENT_SECRET");
      if (!clientId || !clientSecret) return Response.json({ error: "Affiliate OAuth is not configured." }, { status: 500 });
      const tokenRes = await fetch(`${WHOP_OAUTH}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grant_type: "authorization_code",
          code,
          redirect_uri: session.redirect_uri,
          client_id: clientId,
          client_secret: clientSecret,
          code_verifier: session.code_verifier
        }),
        signal: AbortSignal.timeout(15e3)
      });
      const tokens = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok) return Response.json({ error: tokens?.error_description || tokens?.error || `Token exchange failed (${tokenRes.status}).` }, { status: 400 });
      await base44.asServiceRole.entities.OAuthSession.update(session.id, {
        status: "completed",
        auth_metadata: { ...tokens, obtained_at: Date.now() },
        expires_at: new Date(Date.now() + (tokens.expires_in || 3600) * 1e3).toISOString()
      });
      return Response.json({ access_token: tokens.access_token });
    }
    if (action === "refresh") {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
      await requireMfaForRequest(user.id, req);
      const ip = getClientIp(req);
      if (!await checkOAuthRateLimit(base44, ip)) {
        return Response.json({ error: "Too many requests. Please try again later." }, { status: 429 });
      }
      const accessToken = await getValidWhopToken(base44, user.id);
      if (!accessToken) return Response.json({ error: "Session expired. Please reconnect." }, { status: 401 });
      return Response.json({ access_token: accessToken });
    }
    if (action === "get_token") {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
      await requireMfaForRequest(user.id, req);
      const accessToken = await getValidWhopToken(base44, user.id);
      if (!accessToken) return Response.json({ error: "no_session" }, { status: 401 });
      return Response.json({ access_token: accessToken });
    }
    if (action === "logout") {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ ok: true });
      await requireMfaForRequest(user.id, req);
      const page = await base44.asServiceRole.entities.OAuthSession.filter(
        { provider_id: "whop_affiliate", user_id: user.id, status: "completed" },
        { limit: 10 }
      );
      for (const s of page.items || []) {
        await base44.asServiceRole.entities.OAuthSession.update(s.id, { status: "expired" });
      }
      return Response.json({ ok: true });
    }
    if (action === "get_portal") {
      const base44Auth = createClientFromRequest(req);
      const appUser = await base44Auth.auth.me();
      if (!appUser) return Response.json({ error: "Unauthorized" }, { status: 401 });
      const accessToken = await getValidWhopToken(base44Auth, appUser.id);
      if (!accessToken) return Response.json({ error: "Your Whop session expired. Please reconnect." }, { status: 401 });
      const userInfoRes = await fetch(`${WHOP_OAUTH}/userinfo`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(1e4)
      });
      if (!userInfoRes.ok) return Response.json({ error: "Your Whop session expired. Please reconnect." }, { status: 401 });
      const whopUser = await userInfoRes.json();
      const userId = whopUser.sub;
      if (!userId) return Response.json({ error: "Could not identify your Whop account." }, { status: 400 });
      const apiKey = secrets.get("WHOP_API_KEY");
      if (!apiKey) return Response.json({ error: "Affiliate program is not configured." }, { status: 500 });
      const account = await whopGet("/accounts/me", apiKey);
      const accountId = account.id;
      if (!accountId) return Response.json({ error: "Could not resolve the business account." }, { status: 500 });
      let affiliate = null;
      try {
        affiliate = await whopPost("/affiliates", apiKey, { account_id: accountId, user_identifier: userId });
      } catch (e) {
        const list = await whopGet(`/affiliates?account_id=${accountId}`, apiKey);
        affiliate = asArray(list).find((a) => a.user?.id === userId || a.user_id === userId) || null;
        if (!affiliate) throw e;
      }
      if (!affiliate?.id) return Response.json({ error: "Could not create your affiliate record." }, { status: 500 });
      const overridesRaw = await whopGet(`/affiliates/${affiliate.id}/overrides`, apiKey);
      const overrides = asArray(overridesRaw);
      const hasFifty = overrides.some(
        (o) => o.override_type === "rev_share" && !o.product_id && Number(o.commission_value) === 50
      );
      if (!hasFifty) {
        try {
          const created = await whopPost(`/affiliates/${affiliate.id}/overrides`, apiKey, {
            id: affiliate.id,
            override_type: "rev_share",
            commission_value: 50
          });
          overrides.push(created);
        } catch (e) {
        }
      }
      const base44 = createClientFromRequest(req);
      let config2 = { base_referral_url: "", dashboard_url: "", payouts_url: "" };
      try {
        const cfgPage = await base44.asServiceRole.entities.AffiliateConfig.filter({}, { limit: 1 });
        if (cfgPage.items?.[0]) config2 = { ...config2, ...cfgPage.items[0] };
      } catch {
      }
      const affUsername = whopUser.preferred_username || "";
      const baseRef = (config2.base_referral_url || "").replace(/\/+$/, "");
      const referralUrl = baseRef && affUsername ? `${baseRef}/${affUsername}` : "";
      let referralLink = null;
      if (referralUrl) {
        const page = await base44.asServiceRole.entities.AffiliateLink.filter({ user_id: userId, link_type: "referral" }, { limit: 1 });
        let rec = page.items?.[0];
        if (rec) {
          if (rec.whop_url !== referralUrl) {
            rec = await base44.asServiceRole.entities.AffiliateLink.update(rec.id, { whop_url: referralUrl, label: "Your referral link" });
          }
        } else {
          rec = await base44.asServiceRole.entities.AffiliateLink.create({ user_id: userId, code: randomCode(), whop_url: referralUrl, label: "Your referral link", link_type: "referral", account_id: accountId, clicks: 0 });
        }
        referralLink = { code: rec.code, whop_url: rec.whop_url, clicks: rec.clicks || 0 };
      }
      let byCountry = [];
      let byDevice = [];
      let byDay = [];
      let signups = 0;
      try {
        const agg = await base44.asServiceRole.entities.AffiliateClick.aggregate({ query: { affiliate_user_id: userId }, groupBy: "country_code", sort: "-count" });
        byCountry = (agg.rows || []).map((r) => ({ code: r.country_code || "", count: r.count }));
      } catch {
      }
      try {
        const agg = await base44.asServiceRole.entities.AffiliateClick.aggregate({ query: { affiliate_user_id: userId }, groupBy: "device", sort: "-count" });
        byDevice = (agg.rows || []).map((r) => ({ device: r.device || "unknown", count: r.count }));
      } catch {
      }
      try {
        const since = new Date(Date.now() - 29 * 864e5).toISOString();
        const agg = await base44.asServiceRole.entities.AffiliateClick.aggregate({ query: { affiliate_user_id: userId, created_date: { $gte: since } }, dateBucket: { field: "created_date", unit: "day" }, sort: "created_date" });
        byDay = (agg.rows || []).map((r) => ({ date: r.created_date, count: r.count }));
      } catch {
      }
      try {
        signups = await base44.asServiceRole.entities.AffiliateSignup.count({ affiliate_user_id: userId });
      } catch {
      }
      const totalClicks = byCountry.reduce((s, r) => s + (r.count || 0), 0);
      return Response.json({
        user: { id: userId, username: whopUser.preferred_username, name: whopUser.name, email: whopUser.email, picture: whopUser.picture },
        referral_link: referralLink,
        traffic: { total_clicks: totalClicks, by_country: byCountry, by_device: byDevice, by_day: byDay },
        signups,
        commission: 50,
        dashboard_url: config2.dashboard_url || "",
        payouts_url: config2.payouts_url || ""
      });
    }
    if (action === "resolve_link") {
      const { code } = body;
      if (!code || !/^[a-z0-9]{6}$/i.test(code)) return Response.json({ error: "Invalid code." }, { status: 400 });
      const base44 = createClientFromRequest(req);
      const page = await base44.asServiceRole.entities.AffiliateLink.filter({ code }, { limit: 1 });
      const link = page.items?.[0];
      if (!link) return Response.json({ error: "Link not found." }, { status: 404 });
      const ip = getClientIp(req);
      const rlScope = `affclick:${ip}`;
      let recordClick = true;
      try {
        const rlPage = await base44.asServiceRole.entities.RateLimitState.filter({ scope: rlScope }, { limit: 1 });
        const rl = rlPage.items?.[0];
        const now = Date.now();
        const windowMs = 6e4;
        if (rl && rl.window_start && new Date(rl.window_start).getTime() + windowMs > now) {
          if ((rl.count || 0) >= 10) recordClick = false;
          else await base44.asServiceRole.entities.RateLimitState.update(rl.id, { $inc: { count: 1 } });
        } else {
          if (rl) {
            await base44.asServiceRole.entities.RateLimitState.update(rl.id, { count: 1, window_start: new Date(now).toISOString() });
          } else {
            await base44.asServiceRole.entities.RateLimitState.create({ scope: rlScope, count: 1, window_start: new Date(now).toISOString() });
          }
        }
      } catch {
      }
      if (recordClick) {
        try {
          const countryCode = await detectCountryCode(req);
          const device = detectDevice(req.headers.get("user-agent") || "");
          await base44.asServiceRole.entities.AffiliateClick.create({ affiliate_user_id: link.user_id, code, country_code: countryCode, device });
        } catch {
        }
        try {
          await base44.asServiceRole.entities.AffiliateLink.update(link.id, { clicks: (link.clicks || 0) + 1, last_clicked_at: (/* @__PURE__ */ new Date()).toISOString() });
        } catch {
        }
      }
      return Response.json({ whop_url: link.whop_url });
    }
    if (action === "record_signup") {
      const { code } = body;
      if (!code || !/^[a-z0-9]{6}$/i.test(code)) return Response.json({ ok: false });
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
      await requireMfaForRequest(user.id, req);
      const linkPage = await base44.asServiceRole.entities.AffiliateLink.filter({ code }, { limit: 1 });
      const link = linkPage.items?.[0];
      if (!link) return Response.json({ ok: false });
      try {
        const existing = await base44.asServiceRole.entities.AffiliateSignup.filter({ new_user_id: user.id }, { limit: 1 });
        if (existing.items?.length) return Response.json({ ok: true });
        await base44.asServiceRole.entities.AffiliateSignup.create({ affiliate_user_id: link.user_id, new_user_id: user.id, code });
      } catch {
      }
      return Response.json({ ok: true });
    }
    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error) {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
    return Response.json({ error: error?.message || "Request failed.", ...error?.code ? { code: error.code } : {} }, { status });
  }
}

// scripts/scripts/affiliatePortal-runtime.ts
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
    console.error("[affiliatePortal] Unhandled function error:", error);
    return new Response(JSON.stringify({ error: error instanceof Error ? error.message : String(error) }), {
      status: 500,
      headers: { ...CORS, "Content-Type": "application/json" }
    });
  }
});
