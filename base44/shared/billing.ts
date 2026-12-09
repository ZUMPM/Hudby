// ============================================================================
// Hudby — Shared billing logic
// ============================================================================
// One source of truth for DeepSeek pricing and credit calculations.
// Used by every platform entry point (main chat, code/builder, public API)
// via the shared chargeUsage() helper in usageBilling.ts.
//
// Pricing source: https://api-docs.deepseek.com/quick_start/pricing
// Usage fields:   https://api-docs.deepseek.com/api/create-chat-completion/
// ============================================================================

// $1 USD deposited = 1 platform credit = 100 cents in the wallet.
export const CENTS_PER_CREDIT = 100;

// Customer charge = actual DeepSeek API cost (USD) × MULTIPLIER.
export const MULTIPLIER = 10;

// A router alias can report 0/0 pricing even though it bills the actual
// model selected upstream. Treat 0/0 as unknown, not as verified free pricing.
// A model may legitimately have one zero-priced token class, so either positive
// prompt or completion pricing is sufficient when both values are present.
export function hasVerifiedPaidPricing(prompt: unknown, completion: unknown): boolean {
  if (prompt == null || completion == null ||
      typeof prompt === "string" && !prompt.trim() ||
      typeof completion === "string" && !completion.trim()) return false;
  const promptRate = Number(prompt);
  const completionRate = Number(completion);
  return Number.isFinite(promptRate) && promptRate >= 0 &&
    Number.isFinite(completionRate) && completionRate >= 0 &&
    (promptRate > 0 || completionRate > 0);
}

// Get the configurable multiplier from PlatformSettings (cached 60s).
// Falls back to MULTIPLIER if no settings record exists or the entity is unavailable.
let _cachedMultiplier: number | null = null;
let _cacheTime = 0;
export async function getMultiplier(base44: any): Promise<number> {
  if (_cachedMultiplier !== null && Date.now() - _cacheTime < 60000) return _cachedMultiplier;
  try {
    const page = await base44.asServiceRole.entities.PlatformSettings.filter({}, { limit: 1 });
    const m = page.items?.[0]?.payment_multiplier;
    _cachedMultiplier = typeof m === 'number' && m > 0 ? m : MULTIPLIER;
  } catch { _cachedMultiplier = MULTIPLIER; }
  _cacheTime = Date.now();
  return _cachedMultiplier;
}

// DeepSeek model pricing — USD per 1M tokens.
// Off-peak rates are exactly half of peak rates (per DeepSeek docs).
//   deepseek-flash  -> DeepSeek-V4.1-Flash
//   deepseek-v4-pro  -> DeepSeek-V4-Pro-0813 (Pro rates, per official docs)
export const DEEPSEEK_PRICING = {
  "deepseek-flash": {
    display_name: "Flash",
    peak:    { cache_hit: 0.006, cache_miss: 0.30, output: 1.20 },
    offpeak: { cache_hit: 0.003, cache_miss: 0.15, output: 0.60 },
    thinking: { type: "disabled" },
  },
  "deepseek-v4-pro": {
    display_name: "Pro",
    peak:    { cache_hit: 0.044, cache_miss: 1.32, output: 3.96 },
    offpeak: { cache_hit: 0.022, cache_miss: 0.66, output: 1.98 },
    thinking: { type: "enabled" },
  },
} as const;

export const DEFAULT_MODEL = "deepseek-flash";

// Friendly model IDs -> DeepSeek API model names.
export const MODEL_API_MAP = {
  "deepseek-flash": "deepseek-flash",
  "deepseek-v4-pro": "deepseek-v4-pro",
} as const;

// ─── Peak / off-peak determination ───
// Per DeepSeek docs: peak hours are 01:00-04:00 and 06:00-10:00 UTC,
// Monday through Friday, excluding Chinese public holidays. All other hours
// (including weekends and Chinese public holidays in full) are off-peak.
// NOTE: update CHINESE_HOLIDAYS annually when the State Council announces dates.

const CHINESE_HOLIDAYS = new Set<string>([
  // 2025
  "2025-01-01",
  "2025-01-28", "2025-01-29", "2025-01-30", "2025-01-31", "2025-02-01", "2025-02-02", "2025-02-03", "2025-02-04",
  "2025-04-04", "2025-04-05", "2025-04-06",
  "2025-05-01", "2025-05-02", "2025-05-03", "2025-05-04", "2025-05-05",
  "2025-05-31", "2025-06-01", "2025-06-02",
  "2025-10-01", "2025-10-02", "2025-10-03", "2025-10-04", "2025-10-05", "2025-10-06", "2025-10-07", "2025-10-08",
  // 2026
  "2026-01-01",
  "2026-02-15", "2026-02-16", "2026-02-17", "2026-02-18", "2026-02-19", "2026-02-20", "2026-02-21", "2026-02-22",
  "2026-04-04", "2026-04-05", "2026-04-06",
  "2026-05-01", "2026-05-02", "2026-05-03", "2026-05-04", "2026-05-05",
  "2026-06-19", "2026-06-20", "2026-06-21",
  "2026-09-25", "2026-09-26", "2026-09-27",
  "2026-10-01", "2026-10-02", "2026-10-03", "2026-10-04", "2026-10-05", "2026-10-06", "2026-10-07",
]);

export function isPeakUtc(date: Date = new Date()): boolean {
  const day = date.getUTCDay(); // 0 = Sun .. 6 = Sat
  if (day === 0 || day === 6) return false; // weekends are off-peak
  const hour = date.getUTCHours();
  const inWindow = (hour >= 1 && hour < 4) || (hour >= 6 && hour < 10);
  if (!inWindow) return false;
  const ymd = date.toISOString().slice(0, 10);
  return !CHINESE_HOLIDAYS.has(ymd); // holidays are off-peak
}

export function getRates(model: string, date: Date = new Date()) {
  const p = (DEEPSEEK_PRICING as any)[model] || (DEEPSEEK_PRICING as any)[DEFAULT_MODEL];
  return isPeakUtc(date) ? p.peak : p.offpeak;
}

// ─── Normalized token usage ───
// DeepSeek returns prompt_cache_miss_tokens, prompt_cache_hit_tokens, completion_tokens.
export interface TokenUsage {
  cache_miss_tokens: number;
  cache_hit_tokens: number;
  completion_tokens: number;
  provider_cost_usd?: number;
  provider?: string;
  actual_model?: string;
  provider_cost_estimated?: boolean;
  billing_settled?: boolean;
  settled_cache_miss_tokens?: number;
  settled_cache_hit_tokens?: number;
  settled_completion_tokens?: number;
  settled_provider_cost_usd?: number;
  settled_balance_cents?: number;
  settled_customer_charge_cents?: number;
}

// Extract normalized usage from a raw DeepSeek usage object, falling back to
// prompt_tokens (as cache miss) when the cache fields are absent.
export function extractUsage(usage: any): TokenUsage {
  const miss = Number(usage?.prompt_cache_miss_tokens ?? 0);
  const hit = Number(usage?.prompt_cache_hit_tokens ?? 0);
  const completion = Number(usage?.completion_tokens ?? 0);
  const prompt = Number(usage?.prompt_tokens ?? 0);
  const totalMiss = miss || hit ? miss : prompt;
  const providerCost = Number(usage?.provider_cost_usd ?? usage?.cost ?? usage?.total_cost);
  const settled = usage?.billing_settled === true;
  const metadata = {
    ...(Number.isFinite(providerCost) && providerCost >= 0 ? { provider_cost_usd: providerCost } : {}),
    ...(typeof usage?.provider === 'string' ? { provider: usage.provider } : {}),
    ...(typeof usage?.actual_model === 'string' ? { actual_model: usage.actual_model } : {}),
    ...(usage?.provider_cost_estimated === true ? { provider_cost_estimated: true } : {}),
    ...(settled ? { billing_settled: true } : {}),
    ...(settled || Number.isFinite(usage?.settled_cache_miss_tokens) ? { settled_cache_miss_tokens: Number(usage?.settled_cache_miss_tokens ?? totalMiss) } : {}),
    ...(settled || Number.isFinite(usage?.settled_cache_hit_tokens) ? { settled_cache_hit_tokens: Number(usage?.settled_cache_hit_tokens ?? hit) } : {}),
    ...(settled || Number.isFinite(usage?.settled_completion_tokens) ? { settled_completion_tokens: Number(usage?.settled_completion_tokens ?? completion) } : {}),
    ...(settled || Number.isFinite(usage?.settled_provider_cost_usd) ? { settled_provider_cost_usd: Number(usage?.settled_provider_cost_usd ?? providerCost) } : {}),
    ...(Number.isFinite(usage?.settled_balance_cents) ? { settled_balance_cents: Number(usage.settled_balance_cents) } : {}),
    ...(Number.isFinite(usage?.settled_customer_charge_cents) ? { settled_customer_charge_cents: Number(usage.settled_customer_charge_cents) } : {}),
  };
  return { cache_miss_tokens: totalMiss, cache_hit_tokens: hit, completion_tokens: completion, ...metadata };
}

export function addUsage(a: TokenUsage, b: TokenUsage): TokenUsage {
  return {
    cache_miss_tokens: a.cache_miss_tokens + b.cache_miss_tokens,
    cache_hit_tokens: a.cache_hit_tokens + b.cache_hit_tokens,
    completion_tokens: a.completion_tokens + b.completion_tokens,
    ...(Number.isFinite(a.provider_cost_usd) || Number.isFinite(b.provider_cost_usd)
      ? { provider_cost_usd: (a.provider_cost_usd || 0) + (b.provider_cost_usd || 0) } : {}),
    ...(b.provider || a.provider ? { provider: b.provider || a.provider } : {}),
    ...(b.actual_model || a.actual_model ? { actual_model: b.actual_model || a.actual_model } : {}),
    ...(a.provider_cost_estimated || b.provider_cost_estimated ? { provider_cost_estimated: true } : {}),
    ...(Number.isFinite(a.settled_cache_miss_tokens) || Number.isFinite(b.settled_cache_miss_tokens) ? { settled_cache_miss_tokens: (a.settled_cache_miss_tokens || 0) + (b.settled_cache_miss_tokens || 0) } : {}),
    ...(Number.isFinite(a.settled_cache_hit_tokens) || Number.isFinite(b.settled_cache_hit_tokens) ? { settled_cache_hit_tokens: (a.settled_cache_hit_tokens || 0) + (b.settled_cache_hit_tokens || 0) } : {}),
    ...(Number.isFinite(a.settled_completion_tokens) || Number.isFinite(b.settled_completion_tokens) ? { settled_completion_tokens: (a.settled_completion_tokens || 0) + (b.settled_completion_tokens || 0) } : {}),
    ...(Number.isFinite(a.settled_provider_cost_usd) || Number.isFinite(b.settled_provider_cost_usd) ? { settled_provider_cost_usd: (a.settled_provider_cost_usd || 0) + (b.settled_provider_cost_usd || 0) } : {}),
    ...(Number.isFinite(b.settled_balance_cents) || Number.isFinite(a.settled_balance_cents) ? { settled_balance_cents: Number.isFinite(b.settled_balance_cents) ? b.settled_balance_cents : a.settled_balance_cents } : {}),
    ...(Number.isFinite(a.settled_customer_charge_cents) || Number.isFinite(b.settled_customer_charge_cents) ? { settled_customer_charge_cents: (a.settled_customer_charge_cents || 0) + (b.settled_customer_charge_cents || 0) } : {}),
    ...((a.settled_cache_miss_tokens || 0) + (b.settled_cache_miss_tokens || 0) >= a.cache_miss_tokens + b.cache_miss_tokens &&
       (a.settled_cache_hit_tokens || 0) + (b.settled_cache_hit_tokens || 0) >= a.cache_hit_tokens + b.cache_hit_tokens &&
       (a.settled_completion_tokens || 0) + (b.settled_completion_tokens || 0) >= a.completion_tokens + b.completion_tokens ? { billing_settled: true } : {}),
  };
}

export function hasTokens(u: TokenUsage): boolean {
  return u.cache_miss_tokens > 0 || u.cache_hit_tokens > 0 || u.completion_tokens > 0;
}

// OpenRouter server tools can create provider charges independently of model tokens.
export function hasBillableUsage(u: TokenUsage): boolean {
  return hasTokens(u) || (Number.isFinite(u.provider_cost_usd) && Number(u.provider_cost_usd) > 0);
}

// ─── Pure calculation functions ───

// Actual DeepSeek API cost in USD for a request (full precision, no rounding).
export function calcProviderCostUsd(model: string, usage: TokenUsage, date: Date = new Date()): number {
  if (Number.isFinite(usage.provider_cost_usd) && (usage.provider_cost_usd as number) >= 0) return usage.provider_cost_usd as number;
  if (usage.provider === 'openrouter') throw new Error('OpenRouter usage is missing provider cost metadata; refusing to apply DeepSeek rates.');
  const r = getRates(model, date);
  return (
    usage.cache_miss_tokens * r.cache_miss +
    usage.cache_hit_tokens * r.cache_hit +
    usage.completion_tokens * r.output
  ) / 1_000_000;
}

// Customer charge in cents (what we deduct from the wallet).
// Decimal cents — NO rounding to whole cents/credits, NO minimum floor.
// $1 = 1 credit = 100 cents; a $0.0002 request × 10 = 0.002 credits = 0.2 cents.
export function calcCustomerChargeCents(model: string, usage: TokenUsage, date: Date = new Date(), multiplier: number = MULTIPLIER): number {
  const providerCostUsd = calcProviderCostUsd(model, usage, date);
  return providerCostUsd * multiplier * CENTS_PER_CREDIT;
}

// Convert wallet cents to display credits (1 credit = 100 cents).
export function centsToCredits(cents: number): number {
  return cents / CENTS_PER_CREDIT;
}

// Convert dollars to cents.
export function dollarsToCents(dollars: number): number {
  return Math.round(dollars * 100);
}

// Billing frequency options for Whop.
export const FREQUENCIES = {
  one_time: { label: "One-time", billing_period: null },
  weekly: { label: "Weekly", billing_period: 7, discount: 5 },
  monthly: { label: "Monthly", billing_period: 30, discount: 10 },
  annual: { label: "Annual", billing_period: 365, discount: 15 },
};