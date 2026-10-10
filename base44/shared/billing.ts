// ============================================================================
// Echo AI — Shared billing logic
// ============================================================================
// Configurable pricing and credit calculations used by all backend functions.
// Change MULTIPLIER or DEEPSEEK_PRICING here to update the entire system.
// ============================================================================

// $1 USD deposited = 1 platform credit = 100 cents in the wallet.
export const CENTS_PER_CREDIT = 100;

// Credits charged = actual DeepSeek API cost in USD × MULTIPLIER
export const MULTIPLIER = 25;

// DeepSeek model pricing — USD per 1 million tokens.
// Update these when DeepSeek changes their pricing.
// Source: https://api-docs.deepseek.com/quick_start/pricing
export const DEEPSEEK_PRICING = {
  "deepseek-chat": {
    display_name: "3.5 Sonnet",
    input_per_million: 0.27,
    output_per_million: 1.10,
    max_output_tokens: 8192,
  },
  "deepseek-reasoner": {
    display_name: "Opus",
    input_per_million: 0.55,
    output_per_million: 2.19,
    max_output_tokens: 8192,
  },
};

export const DEFAULT_MODEL = "deepseek-chat";

// Map our friendly model IDs to DeepSeek API model names
export const MODEL_API_MAP = {
  "deepseek-chat": "deepseek-chat",
  "deepseek-reasoner": "deepseek-reasoner",
};

// --- Pure calculation functions ---

// Actual DeepSeek API cost in USD for a request
export function calcProviderCostUsd(model, inputTokens, outputTokens) {
  const pricing = DEEPSEEK_PRICING[model] || DEEPSEEK_PRICING[DEFAULT_MODEL];
  const inputCost = (inputTokens * pricing.input_per_million) / 1_000_000;
  const outputCost = (outputTokens * pricing.output_per_million) / 1_000_000;
  return inputCost + outputCost;
}

// Customer charge in cents (what we deduct from the wallet)
export function calcCustomerChargeCents(model, inputTokens, outputTokens) {
  const providerCostUsd = calcProviderCostUsd(model, inputTokens, outputTokens);
  const customerChargeUsd = providerCostUsd * MULTIPLIER;
  return Math.max(1, Math.round(customerChargeUsd * 100));
}

// Convert wallet cents to display credits (1 credit = 100 cents)
export function centsToCredits(cents) {
  return cents / CENTS_PER_CREDIT;
}

// Convert dollars to cents
export function dollarsToCents(dollars) {
  return Math.round(dollars * 100);
}

// Billing frequency options for Whop
export const FREQUENCIES = {
  one_time: { label: "One-time", billing_period: null },
  daily: { label: "Daily", billing_period: 1 },
  monthly: { label: "Monthly", billing_period: 30 },
  annual: { label: "Annual", billing_period: 365 },
};