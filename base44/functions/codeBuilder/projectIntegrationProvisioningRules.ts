const SAFE_CONTAINER_CREATE = /^create_project$/i;
const SAFE_READ = /^(?:list_organizations|list_projects|list_regions|get_project|get_project_url|get_publishable_keys|get_cost|get_project_cost|get_project_cost_estimate|get_organization|get_region)$/i;
const SENSITIVE_TOOL_NAME = /(?:secret|token|api[_-]?key|password|credential|connection[_-]?string)/i;

export function normalizeProvisionToolName(name: string): string {
  return String(name || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[.\\s-]+/g, "_")
    .toLowerCase();
}

export function isProvisioningToolAllowed(
  name: string,
  kind: string | undefined,
  mode: "create" | "existing",
): boolean {
  if (kind === "documentation") return true;
  const normalized = normalizeProvisionToolName(name);
  if (SENSITIVE_TOOL_NAME.test(normalized)) return false;
  if (normalized === "get_cost" || normalized === "confirm_cost") return mode === "create";
  if (SAFE_READ.test(normalized)) return true;
  return mode === "create" && SAFE_CONTAINER_CREATE.test(normalized);
}
