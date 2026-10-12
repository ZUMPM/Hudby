// Shared wallet + usage-charging logic used by both the main chat and the code builder,
// so every DeepSeek call is billed at the same rate (see billing.ts).
import { calcProviderCostUsd, calcCustomerChargeCents } from './billing.ts';

// Returns the user's wallet, or null.
export async function getWallet(base44: any, userId: string) {
  const page = await base44.asServiceRole.entities.Wallet.filter({ user_id: userId }, { limit: 1 });
  return page.items?.[0] || null;
}

// Deducts credits for one usage event and records the transaction + usage record.
// Returns { balance_cents, customer_charge_cents }.
export async function chargeUsage(
  base44: any,
  userId: string,
  wallet: any,
  model: string,
  inputTokens: number,
  outputTokens: number,
  source: string,
  opts: { description?: string; latencyMs?: number } = {},
) {
  const providerCostUsd = calcProviderCostUsd(model, inputTokens, outputTokens);
  const customerChargeCents = calcCustomerChargeCents(model, inputTokens, outputTokens);
  const deductAmount = Math.min(customerChargeCents, wallet.balance);
  const newBalance = wallet.balance - deductAmount;

  await base44.asServiceRole.entities.Wallet.update(wallet.id, {
    balance: newBalance,
    total_spent: (wallet.total_spent || 0) + deductAmount,
  });

  await base44.asServiceRole.entities.Transaction.create({
    user_id: userId,
    amount: -deductAmount,
    type: 'usage_deduction',
    status: 'completed',
    description: opts.description || `DeepSeek ${model} — ${inputTokens} in / ${outputTokens} out tokens`,
    provider: 'deepseek',
    balance_after: newBalance,
    metadata: { model, input_tokens: inputTokens, output_tokens: outputTokens },
  });

  await base44.asServiceRole.entities.UsageRecord.create({
    user_id: userId,
    source,
    model,
    provider: 'deepseek',
    input_tokens: inputTokens,
    output_tokens: outputTokens,
    total_tokens: inputTokens + outputTokens,
    provider_cost_cents: Math.round(providerCostUsd * 100),
    customer_charge_cents: deductAmount,
    status: 'success',
    ...(opts.latencyMs != null ? { latency_ms: opts.latencyMs } : {}),
  });

  return { balance_cents: newBalance, customer_charge_cents: deductAmount };
}