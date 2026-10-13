// Sends the user to a provider's sign-in page.
// Inside the editor preview the app runs in a frame, where sign-in pages refuse to load,
// so the sign-in opens in a new tab instead. Returns "tab" or "redirect".
export function openAuthUrl(url, returnTo = window.location.pathname) {
  let framed = true;
  try { framed = window.self !== window.top; } catch { /* cross-origin parent means framed */ }
  if (framed && window.open(url, "_blank")) return "tab";
  sessionStorage.setItem("oauth_return_to", returnTo);
  window.location.href = url;
  return "redirect";
}