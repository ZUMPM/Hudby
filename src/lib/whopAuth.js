// Whop OAuth 2.1 + PKCE helpers. PKCE verifier and tokens are stored server-side;
// the client only holds the short-lived access_token in memory for the current page session.
import { base44 } from "@/api/base44Client";

// In-memory access token — never persisted to sessionStorage/localStorage.
let memoryAccessToken = null;

// Starts the OAuth flow server-side: the backend generates the PKCE verifier + state
// and returns the authorize URL. The client never sees the verifier.
export async function startWhopOAuth({ popup = null } = {}) {
  const redirect_uri = `${window.location.origin}/affiliate`;
  const res = await base44.functions.invoke("affiliatePortal", { action: "start_oauth", redirect_uri });
  if (res.data?.error) throw new Error(res.data.error);
  if (!res.data?.authorize_url) throw new Error("Could not start OAuth flow.");
  if (popup) popup.location.href = res.data.authorize_url;
  else window.location.href = res.data.authorize_url;
}

// Exchanges the callback code for tokens via the backend (which holds the client_secret).
// The backend looks up the PKCE verifier by state, pins redirect_uri, and stores tokens
// server-side. Only the short-lived access_token is returned to the client (kept in memory).
export async function handleWhopCallback() {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const state = params.get("state");
  const error = params.get("error");
  if (error) throw new Error(params.get("error_description") || error);
  if (!code || !state) throw new Error("No authorization code returned.");
  let res;
  try {
    res = await base44.functions.invoke("affiliatePortal", { action: "exchange_code", code, state });
  } catch (e) {
    const msg = e?.response?.data?.error || e?.response?.data?.message || e?.message || "Token exchange failed.";
    throw new Error(msg);
  }
  const data = res.data;
  if (data?.error) throw new Error(data.error);
  if (!data?.access_token) throw new Error("Whop did not return an access token.");
  memoryAccessToken = data.access_token;
  return memoryAccessToken;
}

// Returns the in-memory token (if any) for compatibility with callers that check its presence.
export function setStoredAccessToken(accessToken) {
  memoryAccessToken = accessToken || null;
}

export function getStoredTokens() {
  return memoryAccessToken ? { access_token: memoryAccessToken } : null;
}

// Clears the in-memory token and expires the server-side session.
export async function clearTokens() {
  memoryAccessToken = null;
  try { await base44.functions.invoke("affiliatePortal", { action: "logout" }); } catch {}
}

// Returns a valid access token, refreshing server-side if needed. Returns null if the user must re-auth.
export async function getValidAccessToken() {
  // Reuse the token returned by the OAuth callback for this page session.
  // The backend still owns refresh tokens and persists the session securely.
  if (memoryAccessToken) return memoryAccessToken;
  try {
    const res = await base44.functions.invoke("affiliatePortal", { action: "get_token" });
    if (res.data?.error || !res.data?.access_token) return null;
    memoryAccessToken = res.data.access_token;
    return memoryAccessToken;
  } catch {
    return null;
  }
}