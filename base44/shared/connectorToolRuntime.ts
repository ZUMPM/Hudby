export const MAX_DEEPSEEK_CONNECTOR_TOOLS = 127;
export const CONNECTOR_TOOLS_REFRESH_TTL_MS = 15 * 60 * 1000;

export function shouldRefreshConnectorTools(
  _tools: unknown[],
  lastTestedAt?: string | null,
  now = Date.now(),
): boolean {
  const timestamp = Date.parse(String(lastTestedAt || ""));
  return !Number.isFinite(timestamp) ||
    now - timestamp > CONNECTOR_TOOLS_REFRESH_TTL_MS;
}
