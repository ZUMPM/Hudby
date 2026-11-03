const SAFE_CONTAINER_CREATE = /^(?:create_(?:project|base|workspace|space|database|site|team|organization|environment|scenario|workflow|automation|zap|folder|flow)|(?:projects?|bases?|workspaces?|spaces?|databases?|sites?|teams?|organizations?|environments?|scenarios?|workflows?|automations?|zaps?|folders?|flows?)_create|create_and_connect_projects?|projects_create_and_connect)$/i;
const SAFE_READ = /^(?:list_|get_|search_|whoami$|docs$)/i;
const SENSITIVE_TOOL_NAME = /(?:secret|token|api[_-]?key|password|credential|connection[_-]?string)/i;

export function normalizeProvisionToolName(name: string): string {
  return String(name || "")
    .replace(/([a-z0-9])([A-Z])/g, "$1_$2")
    .replace(/[.\s-]+/g, "_")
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
  if (normalized === "get_cost" || normalized === "confirm_cost") {
    return mode === "create";
  }
  if (SAFE_READ.test(normalized)) return true;
  return mode === "create" && SAFE_CONTAINER_CREATE.test(normalized);
}
