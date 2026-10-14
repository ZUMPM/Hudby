// Sends the user to a provider's sign-in page.
// Inside the editor preview the app runs in a frame, where sign-in pages refuse to load,
// so the sign-in opens in a new tab instead. Returns "tab" or "redirect".
export function openAuthUrl(url, returnTo = window.location.pathname) {
  // Defense-in-depth: reject non-http(s) schemes (javascript:, data:) before navigation.
  try {
    const parsed = new URL(url);
    const isLocalhost = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
    if (parsed.protocol !== 'https:' && !(isLocalhost && parsed.protocol === 'http:')) {
      throw new Error('Unsafe scheme');
    }
  } catch (e) {
    throw new Error('Invalid or unsafe OAuth URL');
  }
  let framed = true;
  try { framed = window.self !== window.top; } catch { /* cross-origin parent means framed */ }
  if (framed && window.open(url, "_blank")) return "tab";
  sessionStorage.setItem("oauth_return_to", returnTo);
  window.location.href = url;
  return "redirect";
}