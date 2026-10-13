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

// Whop returns money fields as currency strings like "$0.00" — coerce to a number.
function parseMoney(v: any): number {
  if (v == null) return 0;
  const n = Number(String(v).replace(/[^0-9.\-]/g, ""));
  return Number.isFinite(n) ? n : 0;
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

      // 5. Retrieve full affiliate stats (referrals, retention, MRR, revenue).
      let stats: any = affiliate;
      try { stats = await whopGet(`/affiliates/${affiliate.id}`, apiKey); } catch {}

      // 6. Build the affiliate's referral link from the admin-configured base + their Whop username.
      const base44 = createClientFromRequest(req);
      let config: any = { base_referral_url: "", dashboard_url: "", payouts_url: "" };
      try {
        const cfgPage = await base44.asServiceRole.entities.AffiliateConfig.filter({}, { limit: 1 });
        if (cfgPage.items?.[0]) config = { ...config, ...cfgPage.items[0] };
      } catch {}

      const affUsername = whopUser.preferred_username || "";
      const baseRef = (config.base_referral_url || "").replace(/\/+$/, "");
      const referralUrl = baseRef && affUsername ? `${baseRef}/${affUsername}` : "";

      // 7. Upsert a single short link for the referral URL — keep the same code, update the destination if the username changes.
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

      const earnings = parseMoney(stats.total_referral_earnings_usd);

      return Response.json({
        user: { id: userId, username: whopUser.preferred_username, name: whopUser.name, email: whopUser.email, picture: whopUser.picture },
        account: { id: accountId, name: account.title, username: account.route },
        affiliate: {
          id: stats.id,
          status: stats.status,
          created_at: stats.created_at,
          total_referrals_count: stats.total_referrals_count || 0,
          active_members_count: stats.active_members_count || 0,
          monthly_recurring_revenue_usd: parseMoney(stats.monthly_recurring_revenue_usd),
          total_revenue_usd: parseMoney(stats.total_revenue_usd),
          customer_retention_rate: stats.customer_retention_rate || "0",
          customer_retention_rate_ninety_days: stats.customer_retention_rate_ninety_days || "0",
        },
        earnings,
        commission: 50,
        referral_link: referralLink,
        dashboard_url: config.dashboard_url || "",
        payouts_url: config.payouts_url || "",
      });
    }

    if (action === "resolve_link") {
      const { code } = body;
      if (!code) return Response.json({ error: "Missing code." }, { status: 400 });
      const base44 = createClientFromRequest(req);
      const page = await base44.asServiceRole.entities.AffiliateLink.filter({ code }, { limit: 1 });
      const link = page.items?.[0];
      if (!link) return Response.json({ error: "Link not found." }, { status: 404 });
      try { await base44.asServiceRole.entities.AffiliateLink.updateMany({ code }, { $inc: { clicks: 1 }, $currentDate: { last_clicked_at: true } }); } catch {}
      return Response.json({ whop_url: link.whop_url });
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}