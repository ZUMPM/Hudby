import { chargeUsage, hasSpendableCreditBalance, invokeOpenRouterSettlementRpc, refundReservation, reserveCredits } from "./usageBilling.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

type WalletQuery = {
  user_id?: string;
  balance?: { $gte: number };
  reserved?: { $gte: number };
};
type WalletUpdate = { $inc: Record<string, number> };

function makeWalletBase44(wallet: Record<string, number>) {
  const transactions: Record<string, unknown>[] = [];
  const usageRecords: Record<string, unknown>[] = [];
  return {
    transactions,
    usageRecords,
    asServiceRole: {
      entities: {
        Wallet: {
          updateMany(filter: WalletQuery, update: WalletUpdate) {
            if (filter.user_id !== "user-1") return { updated: 0 };
            if (filter.balance?.$gte != null && wallet.balance < filter.balance.$gte) return { updated: 0 };
            if (filter.reserved?.$gte != null && Number(wallet.reserved || 0) < filter.reserved.$gte) return { updated: 0 };
            for (const [key, value] of Object.entries(update.$inc || {})) {
              wallet[key] = Number(wallet[key] || 0) + Number(value);
            }
            return { updated: 1 };
          },
        },
        PlatformSettings: { filter() { return { items: [] }; } },
        Transaction: { create(value: Record<string, unknown>) { transactions.push(value); return value; } },
        UsageRecord: { create(value: Record<string, unknown>) { usageRecords.push(value); return value; } },
      },
    },
  };
}

Deno.test("OpenRouter reservation atomically reduces spendable balance and tracks held credits", async () => {
  const wallet = { balance: 1_000, reserved: 0, total_spent: 0 };
  const base44 = makeWalletBase44(wallet);
  const reserved = await reserveCredits(base44, "user-1", 300);
  assert(reserved, "Sufficient balance should reserve successfully");
  assert(wallet.balance === 700, "Reserved credits must leave the spendable balance");
  assert(wallet.reserved === 300, "Held credits must be tracked separately");
});

Deno.test("OpenRouter reservation rejects concurrent overspend attempts", async () => {
  const wallet = { balance: 100, reserved: 0, total_spent: 0 };
  const base44 = makeWalletBase44(wallet);
  const reserved = await reserveCredits(base44, "user-1", 200);
  assert(!reserved, "Reservation larger than balance must fail");
  assert(wallet.balance === 100 && wallet.reserved === 0, "Failed reservation must not mutate wallet");
});

Deno.test("zero-cent OpenRouter reservations fail closed", async () => {
  const wallet = { balance: 1_000, reserved: 0, total_spent: 0 };
  const base44 = makeWalletBase44(wallet);
  const reserved = await reserveCredits(base44, "user-1", 0, "request-zero");
  assert(!reserved, "A zero-cent reservation must never authorize a provider request");
  assert(wallet.balance === 1_000 && wallet.reserved === 0, "Zero reservation must not mutate the wallet");
});

Deno.test("fractional wallet dust below one spendable micro-credit is unavailable", () => {
  assert(!hasSpendableCreditBalance({ balance: 0.000000999999 }), "Sub-micro-credit residue must not be spendable");
  assert(hasSpendableCreditBalance({ balance: 0.000001 }), "A full micro-credit must remain spendable");
});

Deno.test("OpenRouter reservation release restores available balance", async () => {
  const wallet = { balance: 700, reserved: 300, total_spent: 0 };
  const base44 = makeWalletBase44(wallet);
  await refundReservation(base44, "user-1", 300);
  assert(wallet.balance === 1_000, "Released reservation must return to available balance");
  assert(wallet.reserved === 0, "Released reservation must clear held amount");
});

Deno.test("OpenRouter settlement consumes the hold and charges only actual usage", async () => {
  const wallet = { balance: 700, reserved: 300, total_spent: 0 };
  const base44 = makeWalletBase44(wallet);
  const result = await chargeUsage(
    base44, "user-1", { balance: 1_000 }, "openai/gpt-test",
    { cache_miss_tokens: 100, cache_hit_tokens: 0, completion_tokens: 100, provider: "openrouter", actual_model: "openai/gpt-test", provider_cost_usd: 0.1 },
    "chat", { reservedCents: 300 },
  );
  assert(result.charged, "Usage must settle");
  assert(wallet.balance === 900, "Only the actual 100-cent customer charge should remain deducted");
  assert(wallet.reserved === 0, "Settlement must release the hold");
  assert(wallet.total_spent === 100, "Lifetime spend must include the actual charge");
  assert(base44.transactions.length === 1 && base44.usageRecords.length === 1, "Ledger records should be created");
});

Deno.test("OpenRouter server-tool-only provider costs settle without model tokens", async () => {
  const wallet = { balance: 99, reserved: 1, total_spent: 0 };
  const base44 = makeWalletBase44(wallet);
  const result = await chargeUsage(
    base44, "user-1", { balance: 100 }, "openai/gpt-test",
    { cache_miss_tokens: 0, cache_hit_tokens: 0, completion_tokens: 0, provider: "openrouter", actual_model: "openai/gpt-test", provider_cost_usd: 0.001 },
    "chat", { reservedCents: 1 },
  );
  assert(result.charged, "A server-tool-only cost must be billable");
  assert(result.customer_charge_cents === 1, "The existing 10× multiplier must apply to the tool fee");
  assert(wallet.balance === 99 && wallet.reserved === 0, "The exact reservation should reconcile");
  assert(wallet.total_spent === 1, "Tool-only customer charge must count toward lifetime spend");
  assert(base44.transactions.length === 1 && base44.usageRecords.length === 1, "Tool-only usage must be recorded in both ledgers");
});

Deno.test("OpenRouter settlement cannot drive the wallet negative when actual usage exceeds the hold", async () => {
  const wallet = { balance: 0, reserved: 100, total_spent: 0 };
  const base44 = makeWalletBase44(wallet);
  let failed = false;
  try {
    await chargeUsage(
      base44, "user-1", { balance: 100 }, "openai/gpt-test",
      { cache_miss_tokens: 100, cache_hit_tokens: 0, completion_tokens: 100, provider: "openrouter", actual_model: "openai/gpt-test", provider_cost_usd: 0.5 },
      "chat", { reservedCents: 100 },
    );
  } catch { failed = true; }
  assert(failed, "Settlement above reserved funds must be rejected");
  assert(wallet.balance === 0 && wallet.reserved === 100, "Insufficient settlement must retain hold and never create negative balance");
  assert(base44.transactions.length === 0 && base44.usageRecords.length === 0, "Failed settlement must not write completed ledger rows");
});


Deno.test("OpenRouter settlement RPC sends server credentials and the stable request ID", async () => {
  let calledUrl = "";
  let calledInit: RequestInit | undefined;
  const result = await invokeOpenRouterSettlementRpc(
    { p_user_id: "user-1", p_request_id: "request-123" },
    {
      supabaseUrl: "https://example.supabase.co/",
      serviceRoleKey: "server-only-key",
      fetchImpl: (input, init) => {
        calledUrl = String(input);
        calledInit = init;
        return Promise.resolve(new Response(JSON.stringify({ balance_cents: 900, already_settled: false }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }));
      },
    },
  );
  assert(calledUrl === "https://example.supabase.co/rest/v1/rpc/settle_openrouter_usage", "RPC should target the settlement operation");
  const headers = new Headers(calledInit?.headers);
  assert(headers.get("apikey") === "server-only-key", "Service-role key should authenticate the server-side RPC");
  assert(headers.get("Authorization") === "Bearer server-only-key", "Service-role key should remain in a server request header");
  assert(JSON.parse(String(calledInit?.body)).p_request_id === "request-123", "Stable request ID should reach the database");
  assert(result.balance_cents === 900, "RPC response should be returned");
});

Deno.test("OpenRouter settlement RPC fails closed when the database rejects settlement", async () => {
  let failed = false;
  try {
    await invokeOpenRouterSettlementRpc(
      { p_user_id: "user-1", p_request_id: "request-123" },
      {
        supabaseUrl: "https://example.supabase.co",
        serviceRoleKey: "server-only-key",
        fetchImpl: () => Promise.resolve(new Response(JSON.stringify({ message: "reservation mismatch" }), { status: 409 })),
      },
    );
  } catch (error) {
    failed = String(error).includes("reservation mismatch");
  }
  assert(failed, "A failed settlement must propagate and never be reported as successful");
});
