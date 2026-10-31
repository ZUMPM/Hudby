// Keep email confirmation and password recovery on the stable production
// Vercel project alias. Avoid deployment-specific preview URLs in auth emails.
export const AUTH_SITE_URL = 'https://project-z6dxc-1453443bcltd-5981s-projects.vercel.app/';

export function getAuthRedirectUrl(path) {
  return new URL(String(path).replace(/^\/+/, ''), AUTH_SITE_URL).toString();
}
