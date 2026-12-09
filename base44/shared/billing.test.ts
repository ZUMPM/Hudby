import { addUsage, hasVerifiedPaidPricing } from "./billing.ts";

Deno.test("router 0/0 pricing is unknown rather than verified paid pricing", () => {
  if (hasVerifiedPaidPricing(0, 0)) {
    throw new Error("A zero-priced router alias must use the bounded safety hold.");
  }
});

Deno.test("one positive token rate is sufficient for a paid model", () => {
  if (!hasVerifiedPaidPricing(0, 0.25) || !hasVerifiedPaidPricing(0.1, 0)) {
    throw new Error("A model may legitimately have one zero-priced token class.");
  }
});

Deno.test("missing, negative, and non-finite rates are not verified", () => {
  for (const rates of [[undefined, 0.2], [0.2, null], ["", 0.2], [0.2, ""], [-0.1, 0.2], [0.2, Number.NaN], [Number.POSITIVE_INFINITY, 0.2]]) {
    if (hasVerifiedPaidPricing(rates[0], rates[1])) {
      throw new Error(`Invalid pricing was accepted: ${rates.join(", ")}`);
    }
  }
});


Deno.test("addUsage aggregates already-settled charges and keeps the latest settled balance", () => {
  const combined = addUsage(
    {
      cache_miss_tokens: 100,
      cache_hit_tokens: 0,
      completion_tokens: 200,
      settled_cache_miss_tokens: 100,
      settled_cache_hit_tokens: 0,
      settled_completion_tokens: 200,
      settled_provider_cost_usd: 0.01,
      settled_customer_charge_cents: 0.05,
      settled_balance_cents: 995,
    },
    {
      cache_miss_tokens: 50,
      cache_hit_tokens: 10,
      completion_tokens: 100,
      settled_cache_miss_tokens: 50,
      settled_cache_hit_tokens: 10,
      settled_completion_tokens: 100,
      settled_provider_cost_usd: 0.02,
      settled_customer_charge_cents: 0.10,
      settled_balance_cents: 985,
    },
  );
  if (Math.abs(Number(combined.settled_provider_cost_usd) - 0.03) > 1e-9) throw new Error("Provider costs must aggregate across generations");
  if (Math.abs(Number(combined.settled_customer_charge_cents) - 0.15) > 1e-9) throw new Error("Customer charges must aggregate across generations");
  if (combined.settled_balance_cents !== 985) throw new Error("The most recent settled wallet balance must win");
  if (combined.billing_settled !== true) throw new Error("All settled tokens should mark aggregate usage as settled");
});
