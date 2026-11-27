export const DEFAULT_APP_URL = "https://project-z6dxc.vercel.app";

function httpsOrigin(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password) return null;
    return url.origin;
  } catch {
    return null;
  }
}

/**
 * Resolve a safe checkout return origin.
 * The request headers are untrusted; they may only select an origin that is
 * already configured by the server or is the verified Vercel production app.
 */
export function resolveAppOrigin(options: {
  origin?: string | null;
  referer?: string | null;
  configuredAppUrl?: string | null;
}): string {
  const configuredOrigin = httpsOrigin(options.configuredAppUrl) ||
    DEFAULT_APP_URL;
  const allowedOrigins = new Set([DEFAULT_APP_URL, configuredOrigin]);

  for (const candidate of [options.origin, options.referer]) {
    const candidateOrigin = httpsOrigin(candidate);
    if (candidateOrigin && allowedOrigins.has(candidateOrigin)) {
      return candidateOrigin;
    }
  }

  return configuredOrigin;
}
