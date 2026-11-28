export type WhopCreditEvent = "payment.succeeded" | "refund.created";

export type WhopCreditEventInput = {
  userId: string;
  eventType: WhopCreditEvent;
  eventReference: string;
  amountCents: number;
  description: string;
  checkoutConfigurationId?: string | null;
  paymentId?: string | null;
};

type RpcClient = {
  rpc(
    name: string,
    args: Record<string, unknown>,
  ): Promise<{ data: unknown; error: unknown }>;
};

export async function processWhopCreditEvent(
  client: RpcClient,
  input: WhopCreditEventInput,
): Promise<Record<string, unknown>> {
  if (!input.userId.trim()) {
    throw new Error("Whop credit event requires a user ID");
  }
  if (!input.eventReference.trim()) {
    throw new Error("Whop credit event requires an event reference");
  }
  if (
    !Number.isSafeInteger(input.amountCents) ||
    input.amountCents <= 0
  ) {
    throw new Error("Whop credit event amount must be a positive safe integer");
  }
  if (
    input.eventType !== "payment.succeeded" &&
    input.eventType !== "refund.created"
  ) {
    throw new Error("Unsupported Whop credit event type");
  }

  const { data, error } = await client.rpc("process_whop_credit_event", {
    p_user_id: input.userId,
    p_event_type: input.eventType,
    p_event_reference: input.eventReference,
    p_amount_cents: input.amountCents,
    p_description: input.description,
    p_checkout_configuration_id: input.checkoutConfigurationId ?? null,
    p_payment_id: input.paymentId ?? null,
  });

  if (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Whop credit event could not be committed: ${detail}`);
  }
  if (!data || typeof data !== "object" || Array.isArray(data)) {
    throw new Error("Whop credit event returned an invalid database response");
  }

  const result = data as Record<string, unknown>;
  if (result.success !== true) {
    throw new Error("Whop credit event was not committed successfully");
  }
  return result;
}
