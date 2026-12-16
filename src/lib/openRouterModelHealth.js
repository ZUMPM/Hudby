// Passive model-health signals derived only from real HUDBY requests.
// Never classify user/account limits, unsupported features, or empty completions as outages.
export function isConfirmedOpenRouterModelAvailabilityFailure(status, detail) {
  const message = String(detail || "").toLowerCase();
  if (Number(status) === 404) return /no endpoints? (?:were )?(?:found|available)|no provider endpoints|model (?:was )?not found|model does not exist/.test(message);
  if (Number(status) === 503) return /no (?:eligible )?(?:providers?|endpoints?) (?:are )?(?:available|found)|no available providers|all providers? (?:are )?(?:unavailable|down)/.test(message);
  return false;
}
export function getUnavailableOpenRouterModelIds(events, now = Date.now(), windowMs = 15 * 60 * 1000) {
  const grouped = new Map();
  for (const event of Array.isArray(events) ? events : []) {
    const model = String(event?.model || "").toLowerCase();
    if (!model || String(event?.provider || "openrouter") !== "openrouter" || !["chat", "code"].includes(String(event?.source || "chat"))) continue;
    const timestamp = Date.parse(event?.created_date || "");
    if (!Number.isFinite(timestamp) || now - timestamp < 0 || now - timestamp > windowMs) continue;
    if (!grouped.has(model)) grouped.set(model, []);
    grouped.get(model).push({ ...event, timestamp });
  }
  const unavailable = new Set();
  for (const [model, rows] of grouped) {
    const failures = rows.filter((row) => row.status === "failed" && row.error_type === "provider_unavailable");
    if (!failures.length) continue;
    const latestFailureAt = Math.max(...failures.map((row) => row.timestamp));
    const latestSuccessAt = Math.max(-Infinity, ...rows.filter((row) => row.status === "success").map((row) => row.timestamp));
    if (latestSuccessAt >= latestFailureAt) continue;
    const recentFailures = failures.filter((row) => row.timestamp > latestSuccessAt);
    const requestIds = new Set(recentFailures.map((row) => String(row.request_id || "")).filter(Boolean));
    const userIds = new Set(recentFailures.map((row) => String(row.user_id || "")).filter(Boolean));
    if (requestIds.size >= 3 && userIds.size >= 2) unavailable.add(model);
  }
  return unavailable;
}
