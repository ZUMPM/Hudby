// Affiliate portal: verifies a Whop user (via their OAuth access token), enrolls them as
// a 50% recurring rev-share affiliate for the business, and returns their portal data.
import { secrets } from "base44:runtime";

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

      // 5. Collect referral links + earnings from overrides.
      const links: any[] = [];
      const seen = new Set<string>();
      for (const o of overrides) {
        const url = o.checkout_direct_link || o.product_direct_link;
        if (url && !seen.has(url)) {
          seen.add(url);
          links.push({ url, label: o.product_id ? "Product referral link" : "Your referral link" });
        }
      }
      const earnings = overrides.reduce((sum: number, o: any) => sum + Number(o.total_referral_earnings_usd || 0), 0);

      // 6. Best-effort storefront link when overrides don't carry one.
      if (!links.length && account.username) {
        links.push({ url: `https://whop.com/@${account.username}?a=${whopUser.preferred_username || ""}`, label: "Your referral link" });
      }

      return Response.json({
        user: {
          id: userId,
          username: whopUser.preferred_username,
          name: whopUser.name,
          email: whopUser.email,
          picture: whopUser.picture,
        },
        account: { id: accountId, name: account.name, username: account.username },
        earnings,
        links,
        commission: 50,
      });
    }

    return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}