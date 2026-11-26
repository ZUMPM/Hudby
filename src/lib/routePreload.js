// Warms a route's code-split chunk when the user hovers or focuses its nav link, so the page
// opens instantly. Uses the same dynamic imports as App.jsx, so the bundler reuses the same chunks.
const loaders = {
  "/chat": () => import("@/pages/Chat"),
  "/code": () => import("@/pages/Code"),
  "/image": () => import("@/pages/Image"),
  "/video": () => import("@/pages/Video"),
  "/bots": () => import("@/pages/Bots"),
  "/api-keys": () => import("@/pages/ApiKeys"),
  "/connectors": () => import("@/pages/Connectors"),
  "/admin": () => import("@/pages/Admin"),
  "/billing": () => import("@/pages/Billing"),
  "/affiliate": () => import("@/pages/Affiliate"),
  "/settings": () => import("@/pages/Settings"),
};

const warmed = new Set();

export function preloadRoute(to) {
  const path = String(to || "").split(/[?#]/)[0];
  const load = loaders[path];
  if (!load || warmed.has(path)) return;
  warmed.add(path);
  load().catch(() => warmed.delete(path));
}
