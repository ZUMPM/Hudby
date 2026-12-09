// Shared wallet + usage-charging logic used by every platform entry point
// (main chat, code/builder, public API), so every DeepSeek call is billed at
// the same rate via one server-side function. See billing.ts for pricing.
import {
  calcProviderCostUsd, calcCustomerChargeCents, extractUsage, getMultiplier,
  getRates, MULTIPLIER, CENTS_PER_CREDIT,
  type TokenUsage, hasTokens, hasBillableUsage,
} from './billing.ts';

// Returns the user's wallet, or null.
type WalletReadRuntime = {
  supabaseUrl?: string;
  serviceRoleKey?: string;
  fetchImpl?: typeof fetch;
  reconcileStaleReservations?: (userId: string) => Promise<any>;
};

export async function getWallet(_base44: any, userId: string, runtime: WalletReadRuntime = {}) {
  // Keep the normal Chat preflight to one direct wallet read. Reservation
  // creation already reconciles stale holds atomically; the extra RPC is only
  // needed when the available balance is zero and the handler would otherwise
  // reject the request before it reaches that reservation operation.
  const deno = (globalThis as any).Deno;
  const supabaseUrl = runtime.supabaseUrl || deno?.env?.get?.("SUPABASE_URL");
  const serviceRoleKey = runtime.serviceRoleKey || deno?.env?.get?.("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error("Supabase server credentials are unavailable for wallet reads.");
  }

  let root = String(supabaseUrl);
  while (root.endsWith("/")) root = root.slice(0, -1);
  const url = root + "/rest/v1/wallets?select=*&user_id=eq." + encodeURIComponent(String(userId)) + "&limit=1";
  const readWallet = async () => {
    const response = await (runtime.fetchImpl || fetch)(url, {
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) {
      throw new Error(`Wallet read failed (HTTP ${response.status}).`);
    }
    const rows = await response.json();
    return Array.isArray(rows) ? rows[0] || null : null;
  };

  let wallet = await readWallet();
  if (!wallet || Number(wallet.balance || 0) > 0) return wallet;

  // Only zero-balance wallets need the recovery path: stale orphan holds may
  // be the reason a returning user appears to have no spendable credits.
  try {
    const reconciliation = runtime.reconcileStaleReservations
      ? await runtime.reconcileStaleReservations(String(userId))
      : await invokeOpenRouterRpc("reconcile_stale_openrouter_reservations", {
          p_user_id: String(userId),
        });
    if (reconciliation?.reason !== "wallet_not_found" && !Number.isFinite(Number(reconciliation?.balance_cents))) {
      throw new Error("OpenRouter reservation reconciliation returned an invalid wallet state.");
    }
    wallet = await readWallet();
  } catch (error: any) {
    // A cleanup failure must not turn an ordinary wallet read into a Chat outage.
    // The caller will still reject a genuinely empty wallet; the reservation RPC
    // independently retries stale-hold recovery before accepting a new request.
    console.warn("[billing] zero-balance reservation reconciliation deferred:", error?.message || error);
  }

  return wallet;
}

// Estimate the maximum cost in cents for a request, using peak rates (worst case).
// Used to reserve credits atomically before an AI call — the difference is reconciled
// after the actual usage is known. inputChars is the total message content length
// (rough proxy: ~4 chars per token). maxOutputTokens should match the max_tokens
// sent to DeepSeek so the estimate covers the real ceiling.
export function estimateMaxCostCents(model: string, inputChars: number, maxOutputTokens = 8192): number {
  const rates = getRates(model); // peak rates (worst case)
  const estimatedInputTokens = Math.ceil(inputChars / 4);
  const maxProviderCostUsd = (estimatedInputTokens * rates.cache_miss + maxOutputTokens * rates.output) / 1_000_000;
  const deepSeekEstimate = Math.max(1, Math.ceil(maxProviderCostUsd * MULTIPLIER * CENTS_PER_CREDIT));
  // A modest preflight reserve for OpenRouter model IDs; reconcile against exact provider cost.
  return model.startsWith('deepseek-') ? deepSeekEstimate : Math.max(deepSeekEstimate, 500);
}

// Atomically reserve credits before an AI call. Returns true if the reservation succeeded.
// Uses a conditional updateMany: only decrements if balance >= reserveAmount, so
// concurrent requests can't all pass a stale balance check (TOCTOU fix).
export function hasSpendableCreditBalance(wallet: { balance?: unknown } | null | undefined): boolean {
  const balance = Math.max(0, Number(wallet?.balance) || 0);
  return Math.floor(balance * 1_000_000) / 1_000_000 > 0;
}

export async function reserveCredits(base44: any, userId: string, reserveAmountCents: number, requestId?: string): Promise<boolean> {
  if (!Number.isFinite(reserveAmountCents) || reserveAmountCents <= 0) return false;
  if (requestId) {
    const result = await invokeOpenRouterRpc("reserve_openrouter_credits", { p_user_id: userId, p_request_id: requestId, p_reserved_cents: reserveAmountCents });
    return result?.reserved === true;
  }
  const result = await base44.asServiceRole.entities.Wallet.updateMany(
    { user_id: userId, balance: { $gte: reserveAmountCents } },
    { $inc: { balance: -reserveAmountCents, reserved: reserveAmountCents } },
  );
  return result.updated > 0;
}

// OpenRouter reservations are request-scoped and idempotent; DeepSeek keeps its legacy path.
export async function refundReservation(base44: any, userId: string, cents: number, requestId?: string): Promise<void> {
  if (cents <= 0) return;
  if (requestId) {
    const result = await invokeOpenRouterRpc("release_openrouter_credits", { p_user_id: userId, p_request_id: requestId });
    if (!result || !(result.released === true || result.already_released === true || result.already_settled === true)) throw new Error("OpenRouter reservation could not be released safely.");
    return;
  }
  try {
    const result = await base44.asServiceRole.entities.Wallet.updateMany(
      { user_id: userId, reserved: { $gte: cents } },
      { $inc: { balance: cents, reserved: -cents } },
    );
    if (!result.updated) throw new Error("OpenRouter reservation could not be released safely.");
  } catch (error: any) {
    console.error("[billing] reservation release failed:", error?.message || error);
    throw error;
  }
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
  opts: { description?: string; latencyMs?: number; date?: Date; reservedCents?: number } = {},
) {
  const reservedCents = Math.max(0, Number(opts.reservedCents || 0));
  if ((usage as any).billing_settlement_pending) {
    return { balance_cents: wallet.balance, customer_charge_cents: 0, provider_cost_usd: 0, charged: false, settlement_pending: true };
  }
  const hasSettlementBreakdown = Number.isFinite(usage.settled_cache_miss_tokens) || Number.isFinite(usage.settled_cache_hit_tokens) || Number.isFinite(usage.settled_completion_tokens);
  if (usage.billing_settled && !hasSettlementBreakdown) return { balance_cents: wallet.balance, customer_charge_cents: 0, provider_cost_usd: 0, charged: false, already_settled: true };
  const billableUsage: TokenUsage = hasSettlementBreakdown ? {
    ...usage,
    cache_miss_tokens: Math.max(0, usage.cache_miss_tokens - (usage.settled_cache_miss_tokens || 0)),
    cache_hit_tokens: Math.max(0, usage.cache_hit_tokens - (usage.settled_cache_hit_tokens || 0)),
    completion_tokens: Math.max(0, usage.completion_tokens - (usage.settled_completion_tokens || 0)),
    ...(Number.isFinite(usage.provider_cost_usd) ? { provider_cost_usd: Math.max(0, (usage.provider_cost_usd || 0) - (usage.settled_provider_cost_usd || 0)) } : {}),
  } : usage;

  // Nothing to bill (e.g. a reused plan with no AI call) — refund the full reservation.
  if (!hasBillableUsage(billableUsage)) {
    if (reservedCents > 0 && !hasSettlementBreakdown) await refundReservation(base44, userId, reservedCents);
    return { balance_cents: wallet.balance, customer_charge_cents: 0, provider_cost_usd: 0, charged: false, already_settled: hasSettlementBreakdown };
  }

  const date = opts.date || new Date();
  const multiplier = await getMultiplier(base44);
  const providerCostUsd = calcProviderCostUsd(model, billableUsage, date);
  const customerChargeCents = calcCustomerChargeCents(model, billableUsage, date, multiplier);
  const provider = usage.provider || 'deepseek';
  const actualModel = usage.actual_model || model;

  // Reconcile the pre-call reservation: the wallet was already debited by reservedCents.
  // Net effect on balance: -reservedCents + (reservedCents - customerChargeCents) = -customerChargeCents.
  // $inc is document-level atomic, so concurrent reconciliations accumulate correctly.
  const walletUpdate = await base44.asServiceRole.entities.Wallet.updateMany(
    {
      user_id: userId,
      ...(reservedCents > 0 ? {
        reserved: { $gte: reservedCents },
        balance: { $gte: Math.max(0, customerChargeCents - reservedCents) },
      } : {}),
    },
    { $inc: {
      balance: reservedCents - customerChargeCents,
      ...(reservedCents > 0 ? { reserved: -reservedCents } : {}),
      total_spent: customerChargeCents,
    } },
  );
  if (reservedCents > 0 && !walletUpdate.updated) {
    throw new Error("OpenRouter usage exceeded the safely reserved wallet amount; reservation retained for reconciliation.");
  }

  // Compute from the pre-call wallet read (deterministic). We don't re-read
  // after the write because the read can hit a stale replica and return a
  // balance that doesn't reflect this or concurrent deductions.
  const newBalance = wallet.balance - customerChargeCents;

  await base44.asServiceRole.entities.Transaction.create({
    user_id: userId,
    amount: -customerChargeCents,
    type: 'usage_deduction',
    status: 'completed',
    description: opts.description || `${provider} ${actualModel} — ${usage.completion_tokens} out tokens`,
    provider,
    balance_after: newBalance,
    metadata: {
      model,
      actual_model: actualModel,
      cache_miss_tokens: billableUsage.cache_miss_tokens,
      cache_hit_tokens: billableUsage.cache_hit_tokens,
      completion_tokens: billableUsage.completion_tokens,
      provider_cost_estimated: usage.provider_cost_estimated === true,
    },
  });

  await base44.asServiceRole.entities.UsageRecord.create({
    user_id: userId,
    source,
    model,
    provider,
    input_tokens: billableUsage.cache_miss_tokens + billableUsage.cache_hit_tokens,
    output_tokens: billableUsage.completion_tokens,
    total_tokens: billableUsage.cache_miss_tokens + billableUsage.cache_hit_tokens + billableUsage.completion_tokens,
    provider_cost_cents: providerCostUsd * 100,
    customer_charge_cents: customerChargeCents,
    status: 'success',
    ...(opts.latencyMs != null ? { latency_ms: opts.latencyMs } : {}),
  });

  return { balance_cents: newBalance, customer_charge_cents: customerChargeCents, provider_cost_usd: providerCostUsd, charged: true };
}


// OpenRouter-only atomic settlement. DeepSeek continues to use chargeUsage above.
export async function invokeOpenRouterRpc(
  rpcName: string,
  payload: Record<string, unknown>,
  runtime: { supabaseUrl?: string; serviceRoleKey?: string; fetchImpl?: typeof fetch } = {},
): Promise<any> {
  if (!/^[a-z][a-z0-9_]*$/i.test(rpcName)) throw new Error("Invalid OpenRouter RPC name.");
  const deno = (globalThis as any).Deno;
  const supabaseUrl = runtime.supabaseUrl || deno?.env?.get?.("SUPABASE_URL");
  const serviceRoleKey = runtime.serviceRoleKey || deno?.env?.get?.("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) throw new Error("Supabase server credentials are unavailable for OpenRouter billing.");
  const response = await (runtime.fetchImpl || fetch)(
    `${String(supabaseUrl).replace(/\/+$/, "")}/rest/v1/rpc/${rpcName}`,
    { method: "POST", headers: { apikey: serviceRoleKey, Authorization: `Bearer ${serviceRoleKey}`, "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload), signal: AbortSignal.timeout(8000) },
  );
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`OpenRouter ${rpcName} RPC failed (${response.status}): ${String(result?.message || result?.error || "database rejected request").slice(0, 240)}`);
  if (!result || typeof result !== "object") throw new Error(`OpenRouter ${rpcName} RPC returned an invalid response.`);
  return result;
}

export async function invokeOpenRouterSettlementRpc(
  payload: Record<string, unknown>,
  runtime: { supabaseUrl?: string; serviceRoleKey?: string; fetchImpl?: typeof fetch } = {},
): Promise<any> {
  return invokeOpenRouterRpc("settle_openrouter_usage", payload, runtime);
}

async function markOpenRouterUsageOutcome(userId: string, requestId: string, usageRecordId: string, status: string, errorType?: string) {
  const deno = (globalThis as any).Deno;
  const supabaseUrl = deno?.env?.get?.("SUPABASE_URL");
  const serviceRoleKey = deno?.env?.get?.("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) throw new Error("Supabase server credentials are unavailable for usage outcome updates.");
  const query = new URLSearchParams({
    id: `eq.${usageRecordId}`,
    user_id: `eq.${userId}`,
    provider: "eq.openrouter",
    request_id: `eq.${requestId}`,
  });
  const response = await fetch(`${String(supabaseUrl).replace(/\/+$/, "")}/rest/v1/usage_records?${query.toString()}`, {
    method: "PATCH",
    headers: {
      apikey: serviceRoleKey,
      Authorization: `Bearer ${serviceRoleKey}`,
      "Content-Type": "application/json",
      Prefer: "return=minimal",
    },
    body: JSON.stringify({ status, ...(errorType ? { error_type: errorType } : {}) }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`OpenRouter usage outcome update failed (HTTP ${response.status}).`);
}

export async function settleOpenRouterUsage(
  base44: any,
  userId: string,
  model: string,
  usage: TokenUsage,
  source: string,
  opts: {
    requestId: string;
    generationId?: string;
    description?: string;
    latencyMs?: number;
    date?: Date;
    reservedCents: number;
    outcomeStatus?: string;
    errorType?: string;
  },
) {
  const reservedCents = Math.max(0, Number(opts.reservedCents || 0));
  if (!opts.requestId?.trim() || reservedCents <= 0) {
    throw new Error("OpenRouter settlement requires a request ID and an active credit reservation.");
  }
  if (usage.provider !== "openrouter" || !hasBillableUsage(usage)) {
    throw new Error("OpenRouter settlement received invalid provider usage.");
  }
  const date = opts.date || new Date();
  const multiplier = await getMultiplier(base44);
  const providerCostUsd = calcProviderCostUsd(model, usage, date);
  const calculatedCustomerChargeCents = calcCustomerChargeCents(model, usage, date, multiplier);
  const customerChargeCents = calculatedCustomerChargeCents;
  const actualModel = usage.actual_model || model;
  const inputTokens = usage.cache_miss_tokens + usage.cache_hit_tokens;
  const outputTokens = usage.completion_tokens;
  const result = await invokeOpenRouterSettlementRpc({
    p_user_id: userId,
    p_request_id: opts.requestId,
    p_reserved_cents: reservedCents,
    p_customer_charge_cents: customerChargeCents,
    p_provider_cost_cents: providerCostUsd * 100,
    p_source: source,
    p_model: model,
    p_actual_model: actualModel,
    p_input_tokens: inputTokens,
    p_output_tokens: outputTokens,
    p_total_tokens: inputTokens + outputTokens,
    p_latency_ms: opts.latencyMs ?? null,
    p_generation_id: opts.generationId || null,
    p_provider_cost_estimated: usage.provider_cost_estimated === true,
    p_description: opts.description || `OpenRouter ${actualModel} — ${outputTokens} output tokens`,
    p_cache_miss_tokens: usage.cache_miss_tokens,
    p_cache_hit_tokens: usage.cache_hit_tokens,
    p_completion_tokens: usage.completion_tokens,
  });
  if (opts.outcomeStatus && result.usage_record_id) {
    try {
      await markOpenRouterUsageOutcome(userId, opts.requestId, String(result.usage_record_id), opts.outcomeStatus, opts.errorType);
    } catch (error: any) {
      // The atomic wallet settlement has already succeeded. Keep the response usable
      // and log the metadata-only update failure for operational reconciliation.
      console.error("[billing] OpenRouter usage outcome update failed:", error?.message || error);
    }
  }
  return {
    balance_cents: Number(result.balance_cents),
    customer_charge_cents: Number(result.customer_charge_cents),
    provider_cost_usd: Number(result.provider_cost_cents) / 100,
    charged: result.already_settled !== true,
    already_settled: result.already_settled === true,
    usage_record_id: result.usage_record_id,
  };
}

// Re-export for callers that build usage from a raw DeepSeek response.
export { extractUsage };