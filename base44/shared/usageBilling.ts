// Shared wallet + usage-charging logic used by every platform entry point
// (main chat, code/builder, public API), so every DeepSeek call is billed at
// the same rate via one server-side function. See billing.ts for pricing.
import {
  calcProviderCostUsd, calcCustomerChargeCents, extractUsage, getMultiplier,
  type TokenUsage, hasTokens,
} from './billing.ts';

// Returns the user's wallet, or null.
export async function getWallet(base44: any, userId: string) {
  const page = await base44.asServiceRole.entities.Wallet.filter({ user_id: userId }, { limit: 1 });
  return page.items?.[0] || null;
}

// Deducts credits for one billable request and records the transaction + usage.
// `usage` is the normalized DeepSeek token breakdown (cache miss/hit/completion).
// `date` is the request timestamp used to pick peak/off-peak rates.
// Returns { balance_cents, customer_charge_cents, provider_cost_usd, charged }.
export async function chargeUsage(
  base44: any,
  userId: string,
  wallet: any,
  model: string,
  usage: TokenUsage,
  source: string,
  opts: { description?: string; latencyMs?: number; date?: Date } = {},
) {
  // Nothing to bill (e.g. a reused plan with no AI call) — no ledger entry.
  if (!hasTokens(usage)) {
    return { balance_cents: wallet.balance, customer_charge_cents: 0, provider_cost_usd: 0, charged: false };
  }

  const date = opts.date || new Date();
  const multiplier = await getMultiplier(base44);
  const providerCostUsd = calcProviderCostUsd(model, usage, date);
  const customerChargeCents = calcCustomerChargeCents(model, usage, date, multiplier);

  // Atomic deduction: $inc is document-level atomic, so concurrent requests
  // accumulate correctly. The old read-then-write lost charges when two
  // requests read the same stale balance and the second update overwrote
  // the first — that was the "inconsistent / delayed" usage you saw.
  await base44.asServiceRole.entities.Wallet.updateMany(
    { user_id: userId },
    { $inc: { balance: -customerChargeCents, total_spent: customerChargeCents } },
  );

  // Compute from the pre-call wallet read (deterministic). We don't re-read
  // after the write because the read can hit a stale replica and return a
  // balance that doesn't reflect this or concurrent deductions.
  const newBalance = wallet.balance - customerChargeCents;

  await base44.asServiceRole.entities.Transaction.create({
    user_id: userId,
    amount: -customerChargeCents,
    type: 'usage_deduction',
    status: 'completed',
    description: opts.description || `DeepSeek ${model} — ${usage.completion_tokens} out tokens`,
    provider: 'deepseek',
    balance_after: newBalance,
    metadata: {
      model,
      cache_miss_tokens: usage.cache_miss_tokens,
      cache_hit_tokens: usage.cache_hit_tokens,
      completion_tokens: usage.completion_tokens,
    },
  });

  await base44.asServiceRole.entities.UsageRecord.create({
    user_id: userId,
    source,
    model,
    provider: 'deepseek',
    input_tokens: usage.cache_miss_tokens + usage.cache_hit_tokens,
    output_tokens: usage.completion_tokens,
    total_tokens: usage.cache_miss_tokens + usage.cache_hit_tokens + usage.completion_tokens,
    provider_cost_cents: providerCostUsd * 100,
    customer_charge_cents: customerChargeCents,
    status: 'success',
    ...(opts.latencyMs != null ? { latency_ms: opts.latencyMs } : {}),
  });

  return { balance_cents: newBalance, customer_charge_cents: customerChargeCents, provider_cost_usd: providerCostUsd, charged: true };
}

// Re-export for callers that build usage from a raw DeepSeek response.
export { extractUsage };