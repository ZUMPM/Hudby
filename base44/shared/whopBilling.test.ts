import { processWhopCreditEvent } from "./whopBilling.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

Deno.test("Whop successful payment calls the atomic RPC with exact payment details", async () => {
  let called = false;
  const client = {
    rpc(name: string, args: Record<string, unknown>) {
      called = true;
      assert(
        name === "process_whop_credit_event",
        "Expected the atomic Whop RPC",
      );
      assert(args.p_user_id === "user-1", "Expected the verified account ID");
      assert(
        args.p_event_type === "payment.succeeded",
        "Expected payment event type",
      );
      assert(
        args.p_event_reference === "pay-1",
        "Expected payment ID as idempotency reference",
      );
      assert(args.p_amount_cents === 500, "Expected the exact credit amount");
      assert(
        args.p_checkout_configuration_id === "checkout-1",
        "Expected checkout configuration ID",
      );
      assert(args.p_payment_id === "pay-1", "Expected payment ID");
      return Promise.resolve({
        data: { success: true, already_processed: false, new_balance: 700 },
        error: null,
      });
    },
  };

  const result = await processWhopCreditEvent(client, {
    userId: "user-1",
    eventType: "payment.succeeded",
    eventReference: "pay-1",
    amountCents: 500,
    description: "Whop top-up",
    checkoutConfigurationId: "checkout-1",
    paymentId: "pay-1",
  });

  assert(called, "RPC should be called");
  assert(
    result.success === true && result.new_balance === 700,
    "Expected committed result",
  );
});

Deno.test("Whop duplicate events return the RPC idempotency result without local mutation", async () => {
  const client = {
    rpc() {
      return Promise.resolve({
        data: { success: true, already_processed: true, new_balance: 700 },
        error: null,
      });
    },
  };
  const result = await processWhopCreditEvent(client, {
    userId: "user-1",
    eventType: "payment.succeeded",
    eventReference: "pay-1",
    amountCents: 500,
    description: "Whop top-up",
  });
  assert(
    result.already_processed === true,
    "Duplicate delivery must be acknowledged",
  );
});

Deno.test("Whop refund uses a distinct refund event reference and positive input amount", async () => {
  const client = {
    rpc(_name: string, args: Record<string, unknown>) {
      assert(
        args.p_event_type === "refund.created",
        "Expected refund event type",
      );
      assert(
        args.p_event_reference === "refund_ref-1",
        "Expected refund-specific reference",
      );
      assert(
        args.p_amount_cents === 125,
        "RPC receives positive refund amount",
      );
      return Promise.resolve({
        data: { success: true, already_processed: false, new_balance: 575 },
        error: null,
      });
    },
  };
  const result = await processWhopCreditEvent(client, {
    userId: "user-1",
    eventType: "refund.created",
    eventReference: "refund_ref-1",
    amountCents: 125,
    description: "Whop refund",
  });
  assert(result.success === true, "Expected committed refund");
});

Deno.test("Whop credit event rejects invalid amounts before calling the database", async () => {
  let called = false;
  const client = {
    rpc() {
      called = true;
      return Promise.resolve({ data: { success: true }, error: null });
    },
  };
  let rejected = false;
  try {
    await processWhopCreditEvent(client, {
      userId: "user-1",
      eventType: "payment.succeeded",
      eventReference: "pay-1",
      amountCents: 0,
      description: "Invalid",
    });
  } catch {
    rejected = true;
  }
  assert(rejected && !called, "Invalid amount must fail before RPC");
});

Deno.test("Whop credit event propagates database failures", async () => {
  const client = {
    rpc() {
      return Promise.resolve({
        data: null,
        error: new Error("database unavailable"),
      });
    },
  };
  let message = "";
  try {
    await processWhopCreditEvent(client, {
      userId: "user-1",
      eventType: "payment.succeeded",
      eventReference: "pay-1",
      amountCents: 500,
      description: "Whop top-up",
    });
  } catch (error) {
    message = error instanceof Error ? error.message : String(error);
  }
  assert(
    message.includes("database unavailable"),
    "Database error should be preserved",
  );
});
