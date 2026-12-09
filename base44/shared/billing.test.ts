import { hasVerifiedPaidPricing } from "./billing.ts";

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
