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
  const ip = (h.get("x-forwarded-for") || "").split(",")[0].trim();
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

export default async function (req: Request): Promise<Response> {
  try {
    const body = await req.json();
    const { action } = body;

    if (action === "get_config") {
      return Response.json({ client_id: secrets.get("WHOP_OAUTH_CLIENT_ID") || "" });
    }

    if (action === "exchange_code") {
      const { code, code_verifier, redirect_uri } = body;
      if (!code || !code_verifier || !redirect_uri) return Response.json({ error: "Missing code, code_verifier, or redirect_uri." }, { status: 400 });
      const clientId = secrets.get("WHOP_OAUTH_CLIENT_ID");
      const clientSecret = secrets.get("WHOP_OAUTH_CLIENT_SECRET");
      if (!clientId || !clientSecret) return Response.json({ error: "Affiliate OAuth is not configured." }, { status: 500 });
      const tokenRes = await fetch(`${WHOP_OAUTH}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grant_type: "authorization_code", code, redirect_uri, client_id: clientId, client_secret: clientSecret, code_verifier }),
        signal: AbortSignal.timeout(15000),
      });
      const tokens = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok) return Response.json({ error: tokens?.error_description || tokens?.error || `Token exchange failed (${tokenRes.status}).` }, { status: 400 });
      return Response.json(tokens);
    }

    if (action === "refresh") {
      const { refresh_token } = body;
      if (!refresh_token) return Response.json({ error: "Missing refresh token." }, { status: 400 });
      const clientId = secrets.get("WHOP_OAUTH_CLIENT_ID");
      const clientSecret = secrets.get("WHOP_OAUTH_CLIENT_SECRET");
      if (!clientId || !clientSecret) return Response.json({ error: "Affiliate OAuth is not configured." }, { status: 500 });
      const tokenRes = await fetch(`${WHOP_OAUTH}/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grant_type: "refresh_token", refresh_token, client_id: clientId, client_secret: clientSecret }),
        signal: AbortSignal.timeout(15000),
      });
      const tokens = await tokenRes.json().catch(() => ({}));
      if (!tokenRes.ok) return Response.json({ error: "Session expired. Please reconnect." }, { status: 401 });
      return Response.json(tokens);
    }

    if (action === "get_portal") {
      const accessToken = body.access_token;
      if (!accessToken) return Response.json({ error: "Missing access token." }, { status: 400 });
      const base44Auth = createClientFromRequest(req);
      const appUser = await base44Auth.auth.me();
      if (!appUser) return Response.json({ error: "Unauthorized" }, { status: 401 });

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
      const page = await base44.asServiceRole.entities.AffiliateLink.filter({ code }, { limit: 1 });
      const link = page.items?.[0];
      if (!link) return Response.json({ error: "Link not found." }, { status: 404 });

      // Per-IP rate limit: cap click recording at 10 per minute per IP to prevent inflation.
      const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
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