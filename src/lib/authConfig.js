// Use the stable production alias for all auth email redirects. Do not use a
// deployment-specific Vercel URL: localStorage sessions are origin-scoped, so
// signing in on a deployment URL and returning to the stable alias looks like
// a fresh browser to Supabase.
export const AUTH_SITE_URL = 'https://project-z6dxc.vercel.app/';

export function getAuthRedirectUrl(path) {
  return new URL(String(path).replace(/^\\/+/, ''), AUTH_SITE_URL).toString();
}
