// Affiliate portal: verifies a Whop user (via their OAuth access token), enrolls them as
// a 50% recurring rev-share affiliate for the business, and returns their portal data.
import { secrets } from "base44:runtime";
import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';

const WHOP_API = "https://api.whop.com/api/v1";
const WHOP_OAUTH = "https://api.whop.com/oauth";

async function whopGet(path: string, token: string) {
  const res = await fetch(path.startsWith("http") ? path : `${WHOP_API}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || data?.message || `Whop ${res.status}`);
  return data;
}

async function whopPost(path: string, token: string, body: any) {
  const res = await fetch(path.startsWith("http") ? path : `${WHOP_API}${path}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(15000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || data?.message || `Whop ${res.status}`);
  return data;
}

const asArray = (r: any) => (Array.isArray(r) ? r : (r?.data || []));

function randomCode(len = 6) {
  const chars = "abcdefghijkmnpqrstuvwxyz23456789";
  let s = "";
  for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

// Detect the visitor's country (ISO 2-letter code) from request headers, falling back to an IP geo-lookup.
async function detectCountryCode(req: Request): Promise<string> {
  const h = req.headers;
  const fromHeader = h.get("cf-ipcountry") || h.get("x-vercel-ip-country") || h.get("x-country-code") || h.get("x-geo-country-code") || h.get("x-geo-country") || "";
  if (fromHeader && /^[A-Za-z]{2}$/.test(fromHeader)) return fromHeader.toUpperCase();
  const ip = getClientIp(req);
  if (ip && ip !== "::1" && !ip.startsWith("127.") && !ip.startsWith("10.") && !ip.startsWith("192.168.")) {
    try {
      const r = await fetch(`https://ipapi.co/${ip}/json/`, { signal: AbortSignal.timeout(4000) });
      if (r.ok) {
        const j: any = await r.json();
        if (j && j.country_code && /^[A-Za-z]{2}$/.test(j.country_code)) return j.country_code.toUpperCase();
      }
    } catch {}
  }
  return "";
}

// Detect device type from the User-Agent header.
function detectDevice(ua: string): string {
  if (/tablet|ipad/i.test(ua)) return "tablet";
  if (/mobi|android|iphone|ipod/i.test(ua)) return "mobile";
  return "desktop";
}

// Derive the client IP from platform-controlled headers, not the client-supplied
// leftmost X-Forwarded-For entry (which is spoofable). Prefers dedicated real-IP
// headers set by the CDN/proxy edge, then falls back to the rightmost XFF entry
// (the last trusted proxy's observation of the real client IP).
function getClientIp(req: Request): string {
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

// ─── PKCE + token helpers (server-side) ───

function b64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function sha256B64url(str: string): Promise<string> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str));
  return b64url(new Uint8Array(hash));
}

// Get a valid Whop access token for the user, refreshing server-side if needed.
// Returns null if the user has no active Whop session.
async function getValidWhopToken(base44: any, userId: string): Promise<string | null> {
  const page = await base44.asServiceRole.entities.OAuthSession.filter(
    { provider_id: "whop_affiliate", user_id: userId, status: "completed" },
    { limit: 1, sort: "-updated_date" },
  );
  const session = page.items?.[0];
  if (!session?.auth_metadata?.access_token) return null;

  const meta = session.auth_metadata;
  const expiresAt = (meta.obtained_at || 0) + (meta.expires_in || 3600) * 1000;
  if (Date.now() < expiresAt - 5 * 60 * 1000) return meta.access_token;

  // Need refresh
  if (!meta.refresh_token) return null;
  const clientId = secrets.get("WHOP_OAUTH_CLIENT_ID");
  const clientSecret = secrets.get("WHOP_OAUTH_CLIENT_SECRET");
  if (!clientId || !clientSecret) return null;

  try {
    const tokenRes = await fetch(`${WHOP_OAUTH}/token`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grant_type: "refresh_token", refresh_token: meta.refresh_token, client_id: clientId, client_secret: clientSecret }),
      signal: AbortSignal.timeout(15000),
    });
    const tokens = await tokenRes.json().catch(() => ({}));
    if (!tokenRes.ok || !tokens.access_token) {
      await base44.asServiceRole.entities.OAuthSession.update(session.id, { status: "expired" });
      return null;
    }
    await base44.asServiceRole.entities.OAuthSession.update(session.id, {
      auth_metadata: { ...tokens, obtained_at: Date.now() },
      expires_at: new Date(Date.now() + (tokens.expires_in || 3600) * 1000).toISOString(),
    });
    return tokens.access_token;
  } catch {
    return null;
  }
}

// Per-IP rate limit for OAuth token endpoints (10/min).
async function checkOAuthRateLimit(base44: any, ip: string): Promise<boolean> {
  const scope = `whopoauth:${ip}`;
  try {
    const rlPage = await base44.asServiceRole.entities.RateLimitState.filter({ scope }, { limit: 1 });
    const rl = rlPage.items?.[0];
    const now = Date.now();
    const windowMs = 60000;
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

export default async function (req: Request): Promise<Response> {
  try {
    const body = await req.json();
    const { action } = body;

    if (action === "get_config") {
      return Response.json({ client_id: secrets.get("WHOP_OAUTH_CLIENT_ID") || "" });
    }

    // Generate PKCE verifier + state server-side. The client only receives the authorize URL.
    if (action === "start_oauth") {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
      const clientId = secrets.get("WHOP_OAUTH_CLIENT_ID");
      if (!clientId) return Response.json({ error: "Affiliate OAuth is not configured." }, { status: 500 });

      const codeVerifier = b64url(crypto.getRandomValues(new Uint8Array(32)));
      const codeChallenge = await sha256B64url(codeVerifier);
      const state = b64url(crypto.getRandomValues(new Uint8Array(16)));
      const nonce = b64url(crypto.getRandomValues(new Uint8Array(16)));
      // The client sends its own origin (the public app URL or custom domain),
      // because req.url inside a backend function resolves to the internal
      // platform dispatcher, not the public URL registered in Whop.
      const redirectUri = body.redirect_uri || `${new URL(req.url).origin}/affiliate`;
      // Validate: must be https (or localhost for dev) and end with /affiliate.
      try {
        const parsed = new URL(redirectUri);
        const isLocalhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
        if ((parsed.protocol !== "https:" && !(isLocalhost && parsed.protocol === "http:")) || !parsed.pathname.endsWith("/affiliate")) {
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
        expires_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
      });

      const params = new URLSearchParams({
        response_type: "code",
        client_id: clientId,
        redirect_uri: redirectUri,
        scope: "openid profile email",
        state,
        nonce,
        code_challenge: codeChallenge,
        code_challenge_method: "S256",
      });
      return Response.json({ authorize_url: `${WHOP_OAUTH}/authorize?${params}` });
    }

    if (action === "exchange_code") {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

      const ip = getClientIp(req);
      if (!(await checkOAuthRateLimit(base44, ip))) {
        return Response.json({ error: "Too many requests. Please try again later." }, { status: 429 });
      }

      const { code, state } = body;
      if (!code || !state) return Response.json({ error: "Missing code or state." }, { status: 400 });

      // Look up the PKCE session by state — the verifier never leaves the server.
      const sessionPage = await base44.asServiceRole.entities.OAuthSession.filter(
        { provider_id: "whop_affiliate", state, status: "pending" },
        { limit: 1 },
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

      // redirect_uri is pinned server-side — the client cannot override it.
      const tokenRes = await fetch(`${WHOP_OAUTH}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          grant_type: "authorization_code",
          code,
          redirect_uri: session.redirect_uri,
          client_id: clientId,
          client_secret: clientSecret,
          code_verifier: session.code_verifier,
        }),
        signal: AbortSignal.timeout(15000),
      });
      const tokens = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok) return Response.json({ error: tokens?.error_description || tokens?.error || `Token exchange failed (${tokenRes.status}).` }, { status: 400 });

      // Store tokens server-side — only the short-lived access_token goes to the client.
      await base44.asServiceRole.entities.OAuthSession.update(session.id, {
        status: "completed",
        auth_metadata: { ...tokens, obtained_at: Date.now() },
        expires_at: new Date(Date.now() + (tokens.expires_in || 3600) * 1000).toISOString(),
      });

      return Response.json({ access_token: tokens.access_token });
    }

    if (action === "refresh") {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });

      const ip = getClientIp(req);
      if (!(await checkOAuthRateLimit(base44, ip))) {
        return Response.json({ error: "Too many requests. Please try again later." }, { status: 429 });
      }

      // Uses the stored refresh token — never accepts it from the client.
      const accessToken = await getValidWhopToken(base44, user.id);
      if (!accessToken) return Response.json({ error: "Session expired. Please reconnect." }, { status: 401 });
      return Response.json({ access_token: accessToken });
    }

    // Returns a valid access token for the current page session (in-memory only on the client).
    if (action === "get_token") {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
      const accessToken = await getValidWhopToken(base44, user.id);
      if (!accessToken) return Response.json({ error: "no_session" }, { status: 401 });
      return Response.json({ access_token: accessToken });
    }

    // Clears all Whop OAuth sessions for the authenticated user.
    if (action === "logout") {
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ ok: true });
      const page = await base44.asServiceRole.entities.OAuthSession.filter(
        { provider_id: "whop_affiliate", user_id: user.id, status: "completed" },
        { limit: 10 },
      );
      for (const s of (page.items || [])) {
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

      // 1. Verify the user with Whop userinfo.
      const userInfoRes = await fetch(`${WHOP_OAUTH}/userinfo`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10000),
      });
      if (!userInfoRes.ok) return Response.json({ error: "Your Whop session expired. Please reconnect." }, { status: 401 });
      const whopUser = await userInfoRes.json();
      const userId = whopUser.sub;
      if (!userId) return Response.json({ error: "Could not identify your Whop account." }, { status: 400 });

      const apiKey = secrets.get("WHOP_API_KEY");
      if (!apiKey) return Response.json({ error: "Affiliate program is not configured." }, { status: 500 });

      // 2. Resolve the business account.
      const account = await whopGet("/accounts/me", apiKey);
      const accountId = account.id;
      if (!accountId) return Response.json({ error: "Could not resolve the business account." }, { status: 500 });

      // 3. Create the affiliate (idempotent — returns the existing record if one already exists).
      let affiliate: any = null;
      try {
        affiliate = await whopPost("/affiliates", apiKey, { account_id: accountId, user_identifier: userId });
      } catch (e: any) {
        // Fallback: find the existing affiliate by user id.
        const list = await whopGet(`/affiliates?account_id=${accountId}`, apiKey);
        affiliate = asArray(list).find((a: any) => a.user?.id === userId || a.user_id === userId) || null;
        if (!affiliate) throw e;
      }
      if (!affiliate?.id) return Response.json({ error: "Could not create your affiliate record." }, { status: 500 });

      // 4. Ensure a 50% account-wide rev_share override exists (recurring — all payments, for life).
      const overridesRaw = await whopGet(`/affiliates/${affiliate.id}/overrides`, apiKey);
      const overrides = asArray(overridesRaw);
      const hasFifty = overrides.some(
        (o: any) => o.override_type === "rev_share" && !o.product_id && Number(o.commission_value) === 50,
      );
      if (!hasFifty) {
        try {
          const created = await whopPost(`/affiliates/${affiliate.id}/overrides`, apiKey, {
            id: affiliate.id,
            override_type: "rev_share",
            commission_value: 50,
          });
          overrides.push(created);
        } catch (e: any) {
          // If it already exists or the rate is locked, keep going with the list we have.
        }
      }

      // 4b. Ensure a 50% rev_share override exists for every product (per-product rate).
      // The global override above covers all products account-wide, but we also set
      // an explicit per-product override so both the global and normal rates are 50%.
      try {
        const productsList = await whopGet('/products?per_page=100', apiKey);
        const products = asArray(productsList);
        for (const product of products) {
          const hasProductFifty = overrides.some(
            (o: any) => o.override_type === "rev_share" && o.product_id === product.id && Number(o.commission_value) === 50,
          );
          if (!hasProductFifty) {
            try {
              const created = await whopPost(`/affiliates/${affiliate.id}/overrides`, apiKey, {
                id: affiliate.id,
                override_type: "rev_share",
                commission_value: 50,
                product_id: product.id,
              });
              overrides.push(created);
            } catch (e: any) {
              // If it already exists or the rate is locked, keep going.
            }
          }
        }
      } catch (e: any) {
        // If the products endpoint is unavailable, the global override still covers all products.
      }

      // 5. Read the admin-configured affiliate links.
      const base44 = createClientFromRequest(req);
      let config: any = { base_referral_url: "", dashboard_url: "", payouts_url: "" };
      try {
        const cfgPage = await base44.asServiceRole.entities.AffiliateConfig.filter({}, { limit: 1 });
        if (cfgPage.items?.[0]) config = { ...config, ...cfgPage.items[0] };
      } catch {}

      // 6. Build the referral link from the base + the affiliate's Whop username (auto-updates if the username changes).
      const affUsername = whopUser.preferred_username || "";
      const baseRef = (config.base_referral_url || "").replace(/\/+$/, "");
      const referralUrl = baseRef && affUsername ? `${baseRef}/${affUsername}` : "";

      let referralLink: any = null;
      if (referralUrl) {
        const page = await base44.asServiceRole.entities.AffiliateLink.filter({ user_id: userId, link_type: "referral" }, { limit: 1 });
        let rec: any = page.items?.[0];
        if (rec) {
          if (rec.whop_url !== referralUrl) {
            rec = await base44.asServiceRole.entities.AffiliateLink.update(rec.id, { whop_url: referralUrl, label: "Your referral link" });
          }
        } else {
          rec = await base44.asServiceRole.entities.AffiliateLink.create({ user_id: userId, code: randomCode(), whop_url: referralUrl, label: "Your referral link", link_type: "referral", account_id: accountId, clicks: 0 });
        }
        referralLink = { code: rec.code, whop_url: rec.whop_url, clicks: rec.clicks || 0 };
      }

      // 7. Traffic analytics for the short link (countries, devices, daily chart) + attributed free signups.
      let byCountry: any[] = [];
      let byDevice: any[] = [];
      let byDay: any[] = [];
      let signups = 0;
      try {
        const agg = await base44.asServiceRole.entities.AffiliateClick.aggregate({ query: { affiliate_user_id: userId }, groupBy: "country_code", sort: "-count" });
        byCountry = (agg.rows || []).map((r: any) => ({ code: r.country_code || "", count: r.count }));
      } catch {}
      try {
        const agg = await base44.asServiceRole.entities.AffiliateClick.aggregate({ query: { affiliate_user_id: userId }, groupBy: "device", sort: "-count" });
        byDevice = (agg.rows || []).map((r: any) => ({ device: r.device || "unknown", count: r.count }));
      } catch {}
      try {
        const since = new Date(Date.now() - 29 * 86400000).toISOString();
        const agg = await base44.asServiceRole.entities.AffiliateClick.aggregate({ query: { affiliate_user_id: userId, created_date: { $gte: since } }, dateBucket: { field: "created_date", unit: "day" }, sort: "created_date" });
        byDay = (agg.rows || []).map((r: any) => ({ date: r.created_date, count: r.count }));
      } catch {}
      try { signups = await base44.asServiceRole.entities.AffiliateSignup.count({ affiliate_user_id: userId }); } catch {}
      const totalClicks = byCountry.reduce((s: number, r: any) => s + (r.count || 0), 0);

      return Response.json({
        user: { id: userId, username: whopUser.preferred_username, name: whopUser.name, email: whopUser.email, picture: whopUser.picture },
        referral_link: referralLink,
        traffic: { total_clicks: totalClicks, by_country: byCountry, by_device: byDevice, by_day: byDay },
        signups,
        commission: 50,
        dashboard_url: config.dashboard_url || "",
        payouts_url: config.payouts_url || "",
      });
    }

    if (action === "resolve_link") {
      const { code } = body;
      if (!code || !/^[a-z0-9]{6}$/i.test(code)) return Response.json({ error: "Invalid code." }, { status: 400 });
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
      const page = await base44.asServiceRole.entities.AffiliateLink.filter({ code }, { limit: 1 });
      const link = page.items?.[0];
      if (!link) return Response.json({ error: "Link not found." }, { status: 404 });

      // Per-IP rate limit: cap click recording at 10 per minute per IP to prevent inflation.
      const ip = getClientIp(req);
      const rlScope = `affclick:${ip}`;
      let recordClick = true;
      try {
        const rlPage = await base44.asServiceRole.entities.RateLimitState.filter({ scope: rlScope }, { limit: 1 });
        const rl = rlPage.items?.[0];
        const now = Date.now();
        const windowMs = 60000;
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
      } catch {}

      if (recordClick) {
        try {
          const countryCode = await detectCountryCode(req);
          const device = detectDevice(req.headers.get("user-agent") || "");
          await base44.asServiceRole.entities.AffiliateClick.create({ affiliate_user_id: link.user_id, code, country_code: countryCode, device });
        } catch {}
        try { await base44.asServiceRole.entities.AffiliateLink.update(link.id, { clicks: (link.clicks || 0) + 1, last_clicked_at: new Date().toISOString() }); } catch {}
      }
      return Response.json({ whop_url: link.whop_url });
    }

    if (action === "record_signup") {
      const { code } = body;
      // Validate code format — prevents injection and abuse.
      if (!code || !/^[a-z0-9]{6}$/i.test(code)) return Response.json({ ok: false });
      const base44 = createClientFromRequest(req);
      const user = await base44.auth.me();
      if (!user) return Response.json({ error: "Unauthorized" }, { status: 401 });
      const linkPage = await base44.asServiceRole.entities.AffiliateLink.filter({ code }, { limit: 1 });
      const link = linkPage.items?.[0];
      if (!link) return Response.json({ ok: false });
      // Prevent re-attribution: a user can only be attributed to one affiliate, ever.
      // This stops an attacker from inflating multiple affiliates' signup counts by
      // calling record_signup with different codes.
      try {
        const existing = await base44.asServiceRole.entities.AffiliateSignup.filter({ new_user_id: user.id }, { limit: 1 });
        if (existing.items?.length) return Response.json({ ok: true });
        await base44.asServiceRole.entities.AffiliateSignup.create({ affiliate_user_id: link.user_id, new_user_id: user.id, code });
      } catch {}
      return Response.json({ ok: true });
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}