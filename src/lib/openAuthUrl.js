// Sends the user to a provider's sign-in page.
// When the app is embedded, reserve a blank tab synchronously from the click handler
// before awaiting the backend. Browsers otherwise block the later OAuth popup.
export function prepareAuthWindow() {
  let framed = false;
  try { framed = window.self !== window.top; } catch { framed = true; }
  return {
    framed,
    popup: framed ? window.open("about:blank", "_blank") : null,
  };
}

export function closeAuthWindow(prepared) {
  try {
    if (prepared?.popup && !prepared.popup.closed) prepared.popup.close();
  } catch {}
}

// Opens the provider's sign-in page. A prepared window is preferred in embedded previews.
// Returns "tab" or "redirect".
export function openAuthUrl(url, returnTo = window.location.pathname, prepared = null) {
  try {
    const parsed = new URL(url);
    const isLocalhost = parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1";
    if (parsed.protocol !== "https:" && !(isLocalhost && parsed.protocol === "http:")) {
      throw new Error("Unsafe scheme");
    }
  } catch {
    closeAuthWindow(prepared);
    throw new Error("Invalid or unsafe OAuth URL");
  }

  if (prepared?.framed) {
    if (!prepared.popup || prepared.popup.closed) {
      throw new Error("Your browser blocked the sign-in window. Allow pop-ups for Hudby and try again.");
    }
    try {
      prepared.popup.location.replace(url);
      return "tab";
    } catch {
      closeAuthWindow(prepared);
      throw new Error("Hudby couldn't open the sign-in window. Allow pop-ups and try again.");
    }
  }

  let framed = false;
  try { framed = window.self !== window.top; } catch { framed = true; }
  if (framed) {
    const tab = window.open(url, "_blank");
    if (tab) return "tab";
    throw new Error("Your browser blocked the sign-in window. Allow pop-ups for Hudby and try again.");
  }

  sessionStorage.setItem("oauth_return_to", returnTo);
  window.location.href = url;
  return "redirect";
}
