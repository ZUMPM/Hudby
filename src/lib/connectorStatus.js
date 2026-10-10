// Labels for each integration's connect readiness (from the provider audit).
export const READINESS = {
  ready: { label: "One-click", hint: "Click Connect and sign in — no keys needed", tone: "--hudby-accent-rgb" },
  needs_app: { label: "Needs app setup", hint: "An admin must register an OAuth app once", tone: "--hudby-warning-rgb" },
  needs_user_key: { label: "Personal key", hint: "Each user pastes their own API key or token", tone: "--hudby-muted-rgb" },
  needs_server_url: { label: "Bring your server", hint: "No official remote server — connect your own", tone: "--hudby-muted-rgb" },
  unavailable: { label: "Unavailable", hint: "The provider's server didn't respond correctly", tone: "--hudby-danger-rgb" },
  unchecked: { label: "Not checked", hint: "An admin can re-check to detect the sign-in method", tone: "--hudby-muted-rgb" },
};

export const READINESS_ORDER = ["ready", "needs_app", "needs_user_key", "needs_server_url", "unavailable", "unchecked"];

export function readinessOf(audit) {
  return audit?.readiness || "unchecked";
}