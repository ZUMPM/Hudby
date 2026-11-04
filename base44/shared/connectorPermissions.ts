// Project-scoped MCP permission policy for App Builder.
// Explicit project selection grants ordinary read/create/update actions only.
// Destructive, financial-execution, messaging and on-chain side effects need separate explicit permission.

export function isProjectAutoApprovedTool(
  tool:
    | { name?: string; annotations?: Record<string, unknown> }
    | null
    | undefined,
): boolean {
  if (!tool) return false;
  if (
    tool.annotations?.destructiveHint === true ||
    tool.annotations?.requiresApproval === true ||
    tool.annotations?.["neon/requiresApproval"] === true ||
    tool.annotations?.["neon/requires_approval"] === true
  ) return false;
  const name = String(tool.name || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .toLowerCase();
  return !/(^|[^a-z])(delete|remove|destroy|drop|purge|refund|revoke|disable|activate_(?:scenario|workflow|zap|automation|flow)|enable_(?:scenario|workflow|zap|automation|flow)|publish_(?:scenario|workflow|zap|automation|flow)|run_(?:scenario|workflow|zap|automation|flow)|(?:scenario|workflow|zap|automation|flow)_(?:activate|enable|publish|run)|cancel|terminate|charge|capture|payout|withdraw|transfer|send|invite|subscribe|subscription|execute|submit|sign|mint|burn|bridge|swap|trade|purchase|approve|approve_token|payment_intent|deploy_contract|create_wallet|import_wallet|transaction|wire|bank_transfer|confirm_cost|create_project|apply_migration|deploy_edge_function|create_edge_function_secret|set_secret|set_secrets|update_auth_config|update_auth_settings)(?=$|[^a-z])/i
    .test(name);
}
