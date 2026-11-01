import { isProjectAutoApprovedTool } from "./connectorPermissions.ts";

Deno.test("explicit project selection permits non-destructive connector actions", () => {
  const approved = ["connection-1"];
  const connectionId = "connection-1";
  const selected = approved.includes(connectionId);
  if (!selected || !isProjectAutoApprovedTool({ name: "create_table" })) {
    throw new Error(
      "An explicitly enabled project connector should allow ordinary create actions.",
    );
  }
  if (
    !isProjectAutoApprovedTool({ name: "list_records" }) ||
    !isProjectAutoApprovedTool({ name: "update_record" })
  ) {
    throw new Error(
      "Read and update actions should be allowed for explicitly enabled connectors.",
    );
  }
});

Deno.test("mentioning or discovering a connector does not grant project permission", () => {
  const approved: string[] = [];
  const connectionId = "connection-mentioned-in-chat";
  const canRun = approved.includes(connectionId) &&
    isProjectAutoApprovedTool({ name: "create_table" });
  if (canRun) {
    throw new Error(
      "A connector mention must not grant project-level permission.",
    );
  }
});

Deno.test("destructive connector actions remain blocked by project-level selection", () => {
  const destructiveNames = [
    "delete_record",
    "remove_user",
    "drop_table",
    "refund_payment",
    "revoke_token",
    "disable_integration",
    "cancel_subscription",
    "create_subscription",
    "create_payment_intent",
    "execute_transaction",
    "initiate_bank_transfer",
    "submit_wire",
    "capture_payment",
    "create_payout",
    "withdraw_funds",
    "send_email",
    "send_message",
    "invite_user",
    "mint_tokens",
    "burn_tokens",
    "bridge_assets",
    "swap_assets",
    "approve_token",
    "approve_spender",
    "deploy_contract",
    "create_wallet",
    "import_wallet",
  ];
  for (const name of destructiveNames) {
    if (isProjectAutoApprovedTool({ name })) {
      throw new Error(
        "Destructive action was incorrectly auto-approved: " + name,
      );
    }
  }
  if (
    isProjectAutoApprovedTool({
      name: "update_record",
      annotations: { destructiveHint: true },
    })
  ) {
    throw new Error(
      "MCP destructiveHint annotation must override the ordinary action name.",
    );
  }
});
