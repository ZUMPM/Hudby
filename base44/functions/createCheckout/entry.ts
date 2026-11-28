import { createClientFromRequest } from 'hudby:supabase-compat';
import { secrets } from 'hudby:runtime';
import { dollarsToCents, FREQUENCIES } from '../../shared/billing.ts';
import { checkRpm } from '../../shared/rateLimiter.ts';
import { resolveAppOrigin } from '../../shared/appOrigin.ts';
import { requireMfaForRequest } from '../../shared/mfa.ts';

const WHOP_API = 'https://api.whop.com/api/v1';
const PRODUCT_TITLE = 'Hudby Refill';

// Resolve redirects from a server-configured app origin and an explicit allowlist.
function resolveAppUrl(req) {
  return resolveAppOrigin({
    origin: req.headers?.get?.('origin'),
    referer: req.headers?.get?.('referer'),
    configuredAppUrl: secrets.get('APP_URL'),
  });
}

async function whopFetch(path, options = {}) {
  const apiKey = secrets.get('WHOP_API_KEY');
  if (!apiKey) throw new Error('WHOP_API_KEY not configured');
  const res = await fetch(`${WHOP_API}${path}`, {
    ...options,
    headers: {
      'Authorization': `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      ...options.headers,
    },
    signal: AbortSignal.timeout(15000),
  });
  const text = await res.text();
  let data;
  try { data = text ? JSON.parse(text) : {}; } catch { data = { raw: text }; }
  if (!res.ok) throw new Error(`Whop API ${res.status}: ${text.slice(0, 200)}`);
  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// Product: there is only ONE product — "Hudby Refill". Every pricing plan
// (one-time, weekly, monthly, annual, any amount) lives under this single
// product. Never create a new product per checkout link.
// ─────────────────────────────────────────────────────────────────────────────
async function getOrCreateProduct() {
  const accounts = await whopFetch('/accounts?first=2');
  if (accounts.data?.length !== 1) {
    throw new Error('Billing requires a Whop API key scoped to one account');
  }
  const accountId = accounts.data[0].id;
  const list = await whopFetch(`/products?account_id=${encodeURIComponent(accountId)}&first=100`);
  const existing = (list.data || []).find(
    (p) => p.title === PRODUCT_TITLE || p.name === PRODUCT_TITLE
  );
  if (existing) {
    // Ensure the affiliate rate is 50% (Whop defaults to 30%).
    if (Number(existing.global_affiliate_percentage) !== 50 || Number(existing.member_affiliate_percentage) !== 50) {
      try {
        const updated = await whopFetch(`/products/${existing.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            global_affiliate_percentage: 50,
            member_affiliate_percentage: 50,
          }),
        });
        return updated;
      } catch {
        // If the update fails, return the existing product as-is.
      }
    }
    return existing;
  }

  const created = await whopFetch('/products', {
    method: 'POST',
    body: JSON.stringify({
      title: PRODUCT_TITLE,
      description: 'Credit top-up for Hudby — $1 = 1 credit',
      account_id: accountId,
      global_affiliate_percentage: 50,
      member_affiliate_percentage: 50,
    }),
  });
  return created;
}

// ─────────────────────────────────────────────────────────────────────────────
// Plan reuse: before creating a new plan, check if an existing plan under
// the same product already matches this price + billing period. This keeps
// the Whop dashboard clean — one plan per unique price/frequency combo,
// not a new plan for every checkout.
// ─────────────────────────────────────────────────────────────────────────────
async function findExistingPlan(productId, accountId, freqConfig, amountDollars) {
  try {
    const list = await whopFetch(`/plans?account_id=${encodeURIComponent(accountId)}&product_ids[]=${encodeURIComponent(productId)}&first=100`);
    const plans = list.data || [];
    const isRenewal = !!freqConfig.billing_period;
    return plans.find((p) => {
      // Filter to plans belonging to this product
      const pProductId = p.product_id || p.product?.id;
      if (pProductId && pProductId !== productId) return false;
      const bp = p.billing_period ?? null;
      if (isRenewal) {
        return bp === freqConfig.billing_period
          && Number(p.renewal_price) === Math.round(amountDollars * (1 - (freqConfig.discount || 0) / 100) * 100) / 100
          && Number(p.strike_through_renewal_price) === amountDollars
          && Number(p.metadata?.credit_cents || 0) === dollarsToCents(amountDollars);
      }
      return bp === null && Number(p.initial_price) === amountDollars;
    });
  } catch {
    // If the plans endpoint is unavailable, fall back to creating a new plan
    return null;
  }
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });
    await requireMfaForRequest(user.id, req);
    // The signed-in Supabase Auth email is required for every Whop checkout.
    if (typeof user.email !== 'string' || !user.email.trim()) {
      return Response.json({ error: 'Your Hudby account must have a verified email before checkout.' }, { status: 400 });
    }

    try { await checkRpm(base44, user.id); } catch (e) {
      if (e.code === 'rate_limit') return Response.json({ error: e.message, code: 'rate_limit' }, { status: 429 });
      throw e;
    }

    const body = await req.json();
    const amountDollars = parseFloat(body.amount);
    const frequency = body.frequency || 'one_time';
    const APP_URL = resolveAppUrl(req);

    // --- Validate amount ($5 – $2,000) ---
    if (isNaN(amountDollars) || amountDollars < 5 || amountDollars > 2000) {
      return Response.json({ error: 'Amount must be between $5 and $2,000' }, { status: 400 });
    }

    const freqConfig = FREQUENCIES[frequency];
    if (!freqConfig) {
      return Response.json({ error: 'Invalid billing frequency' }, { status: 400 });
    }

    const creditCents = dollarsToCents(amountDollars); // Preserve the full credit amount selected.
    const discountRate = freqConfig.discount || 0;
    const chargedAmountDollars = Math.round(amountDollars * (1 - discountRate / 100) * 100) / 100;
    const amountCents = dollarsToCents(chargedAmountDollars);

    // Always create a fresh Whop checkout configuration for each checkout attempt.
    // Whop checkout configuration URLs are short-lived and must never be reused
    // from an older pending Payment record. The existing plan is still reused
    // below, preserving the exact dynamic amount and billing frequency.

    // --- Get or create the single "Hudby Refill" product ---
    const product = await getOrCreateProduct();
    const productId = product.id;
    const accountId = product.company_id || product.account?.id;

    // --- Try to reuse an existing plan matching this price + frequency ---
    const existingPlan = await findExistingPlan(productId, accountId, freqConfig, amountDollars);

    let checkoutConfigPayload;
    let planId;

    if (existingPlan) {
      // ✅ Reuse the existing plan — no new plan created in Whop
      planId = existingPlan.id;
      checkoutConfigPayload = {
        plan_id: planId,
        account_id: accountId,
        mode: 'payment',
        metadata: {
          user_id: user.id,
          email: user.email,
          amount_cents: String(amountCents),
          credit_cents: String(creditCents),
          frequency,
        },
        redirect_url: `${APP_URL}/billing?status=success`,
      };
    } else {
      // No matching plan — create a new one inline under the same product
      const planTitle = freqConfig.billing_period
        ? `Hudby ${freqConfig.label} $${amountDollars.toFixed(2)}`
        : `Hudby $${amountDollars.toFixed(2)}`;

      checkoutConfigPayload = {
        plan: {
          company_id: accountId,
          product_id: productId,
          currency: 'usd',
          plan_type: freqConfig.billing_period ? 'renewal' : 'one_time',
          title: planTitle,
          force_create_new_plan: true,
          // Hide from the public store page — these are private checkout links.
          visibility: 'hidden',
          // For renewal plans: initial_price=0 so the customer only pays the
          // renewal_price at checkout (not initial + first renewal = 2×).
          // For one-time plans: initial_price is the full charge.
          ...(freqConfig.billing_period
            ? { billing_period: freqConfig.billing_period, renewal_price: chargedAmountDollars, strike_through_renewal_price: amountDollars, initial_price: 0, metadata: { credit_cents: String(creditCents), discount_percent: String(discountRate) } }
            : { initial_price: amountDollars }),
        },
        mode: 'payment',
        metadata: {
          user_id: user.id,
          email: user.email,
          amount_cents: String(amountCents),
          credit_cents: String(creditCents),
          frequency,
        },
        redirect_url: `${APP_URL}/billing?status=success`,
      };
    }

    // --- Create Whop checkout configuration ---
    const checkoutConfig = await whopFetch('/checkout_configurations', {
      method: 'POST',
      body: JSON.stringify(checkoutConfigPayload),
    });

    const checkoutUrlRaw = checkoutConfig.purchase_url || checkoutConfig.url || checkoutConfig.checkout_url;
    if (!checkoutUrlRaw) {
      throw new Error('Whop did not return a checkout URL');
    }

    // Prefill and lock the email field so the customer can't change it.
    // Per Whop docs: ?email=<email>&email.disabled=1 fills and locks the field.
    const checkoutUrlObj = new URL(checkoutUrlRaw);
    checkoutUrlObj.searchParams.set('email', user.email);
    checkoutUrlObj.searchParams.set('email.disabled', '1');
    const checkoutUrl = checkoutUrlObj.toString();

    // Capture the plan ID from the response if we created a new one inline
    if (!planId) {
      planId = checkoutConfig.plan?.id || checkoutConfig.plan_id || '';
    }

    // --- Create Payment record (service role — create is admin-only) ---
    // provider_order_id = checkout configuration ID — the webhook matches on this.
    const payment = await base44.asServiceRole.entities.Payment.create({
      user_id: user.id,
      amount_cents: amountCents,
      credit_cents: creditCents,
      status: 'pending',
      provider: 'whop',
      checkout_url: checkoutUrl,
      provider_order_id: checkoutConfig.id,
      idempotency_key: `${user.id}-${amountCents}-${frequency}-${Date.now()}`,
      metadata: { frequency, plan_id: planId },
    });

    return Response.json({
      checkout_url: checkoutUrl,
      checkout_session_id: checkoutConfig.id,
      payment_id: payment.id,
      amount_cents: amountCents,
      credit_cents: creditCents,
      frequency,
      plan_id: planId,
      customer_email: user.email,
    });
  } catch (error) {
    const status = Number.isInteger(error?.status) && error.status >= 400 && error.status <= 599 ? error.status : 500;
    return Response.json({ error: error?.message || 'Request failed.', ...(error?.code ? { code: error.code } : {}) }, { status });
  }
}