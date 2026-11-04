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

Deno.test("automation activation is gated without blocking database queries or form publishing", () => {
  if (!isProjectAutoApprovedTool({ name: "create_scenario" })) {
    throw new Error("Creating a disabled draft automation should be allowed.");
  }
  if (!isProjectAutoApprovedTool({ name: "run_sql" })) {
    throw new Error(
      "Ordinary SQL tool calls should not be blocked by automation activation safeguards.",
    );
  }
  if (!isProjectAutoApprovedTool({ name: "publish_form" })) {
    throw new Error(
      "Publishing a requested public form should remain available.",
    );
  }
  for (
    const name of [
      "activate_scenario",
      "enable_workflow",
      "publish_zap",
      "run_scenario",
      "scenario_publish",
    ]
  ) {
    if (isProjectAutoApprovedTool({ name })) {
      throw new Error(
        "Automation activation/execution must require explicit approval: " +
          name,
      );
    }
  }
});

Deno.test("Supabase schema, function deployment and secret changes require explicit approval", () => {
  for (
    const name of [
      "apply_migration",
      "deploy_edge_function",
      "create_edge_function_secret",
      "set_secret",
      "set_secrets",
      "update_auth_config",
    ]
  ) {
    if (isProjectAutoApprovedTool({ name })) {
      throw new Error(
        "Sensitive Supabase action was incorrectly auto-approved: " + name,
      );
    }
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
    "activate_scenario",
    "enable_workflow",
    "publish_zap",
    "run_scenario",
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
    "create_project",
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
