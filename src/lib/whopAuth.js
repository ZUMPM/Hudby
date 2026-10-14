// Whop OAuth 2.1 + PKCE helpers. The authorize redirect is client-side; the token exchange
// and refresh happen server-side (the Whop app requires a client_secret).
import { base44 } from "@/api/base44Client";

const STORAGE_KEY = "whop_oauth_tokens";
const PKCE_KEY = "whop_oauth_pkce";
const OAUTH_BASE = "https://api.whop.com/oauth";

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/[+/=]/g, (c) => ({ "+": "-", "/": "_", "=": "" })[c]);
}
function randomString(len) {
  return base64url(crypto.getRandomValues(new Uint8Array(len)));
}
async function sha256(str) {
  return base64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(str))));
}

export async function startWhopOAuth(clientId, redirectUri) {
  const pkce = { codeVerifier: randomString(32), state: randomString(16), nonce: randomString(16) };
  sessionStorage.setItem(PKCE_KEY, JSON.stringify(pkce));
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: "openid profile email",
    state: pkce.state,
    nonce: pkce.nonce,
    code_challenge: await sha256(pkce.codeVerifier),
    code_challenge_method: "S256",
  });
  window.location.href = `${OAUTH_BASE}/authorize?${params}`;
}

// Exchanges the callback code for tokens via the backend (which holds the client_secret).
export async function handleWhopCallback(redirectUri) {
  const params = new URLSearchParams(window.location.search);
  const code = params.get("code");
  const state = params.get("state");
  const error = params.get("error");
  if (error) throw new Error(params.get("error_description") || error);
  if (!code) throw new Error("No authorization code returned.");
  const stored = JSON.parse(sessionStorage.getItem(PKCE_KEY) || "null");
  sessionStorage.removeItem(PKCE_KEY);
  if (!stored || state !== stored.state) throw new Error("Invalid OAuth state. Please try again.");
  let res;
  try {
    res = await base44.functions.invoke("affiliatePortal", {
      action: "exchange_code",
      code,
      code_verifier: stored.codeVerifier,
      redirect_uri: redirectUri,
    });
  } catch (e) {
    const msg = e?.response?.data?.error || e?.response?.data?.message || e?.message || "Token exchange failed.";
    throw new Error(msg);
  }
  const tokens = res.data;
  if (tokens?.error) throw new Error(tokens.error);
  if (!tokens?.access_token) throw new Error("Whop did not return an access token.");
  const full = { ...tokens, obtained_at: Date.now() };
  storeTokens(full);
  return full;
}

export function storeTokens(tokens) {
  sessionStorage.setItem(STORAGE_KEY, JSON.stringify(tokens));
}
export function getStoredTokens() {
  try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "null"); } catch { return null; }
}
export function clearTokens() {
  sessionStorage.removeItem(STORAGE_KEY);
  sessionStorage.removeItem(PKCE_KEY);
}

// Returns a valid access token, refreshing server-side if needed. Returns null if the user must re-auth.
export async function getValidAccessToken() {
  const tokens = getStoredTokens();
  if (!tokens) return null;
  const expiresAt = tokens.obtained_at + (tokens.expires_in || 3600) * 1000;
  if (Date.now() < expiresAt - 5 * 60 * 1000) return tokens.access_token;
  if (!tokens.refresh_token) { clearTokens(); return null; }
  try {
    const res = await base44.functions.invoke("affiliatePortal", { action: "refresh", refresh_token: tokens.refresh_token });
    const fresh = res.data;
    if (fresh?.error || !fresh?.access_token) { clearTokens(); return null; }
    const full = { ...fresh, obtained_at: Date.now() };
    storeTokens(full);
    return full.access_token;
  } catch {
    clearTokens();
    return null;
  }
}