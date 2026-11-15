// Netlify REST API helpers (https://open-api.netlify.com) — called with the user's own Netlify token.
const NF = 'https://api.netlify.com/api/v1';

export async function nf(token: string, method: string, path: string, body?: any) {
  const res = await fetch(`${NF}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      'User-Agent': 'echo-ai',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok) {
    const msg = res.status === 401
      ? 'Netlify rejected the saved sign-in. Reconnect Netlify and try again.'
      : `Netlify: ${data?.message || data?.error || `HTTP ${res.status}`}`;
    const err: any = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

// true when the token works with the Netlify REST API
export async function checkNetlifyToken(token: string) {
  try { await nf(token, 'GET', '/user'); return true; }
  catch (error: any) {
    if ([401, 403].includes(Number(error?.status))) return false;
    throw error;
  }
}

// Site names are global on Netlify — fall back to a suffix, then to a Netlify-generated name.
export async function createSite(token: string, name: string, projectId?: string) {
  const base = (name || 'hudby-app').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'hudby-app';
  // Stable project-derived name lets Hudby recover a site after an ambiguous create response.
  const suffix = String(projectId || '').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(-8) || Math.random().toString(36).slice(2, 6);
  const candidate = `${base}-${suffix}`;
  const findExisting = async () => {
    const sites = await nf(token, 'GET', `/sites?name=${encodeURIComponent(candidate)}&per_page=100`);
    return (Array.isArray(sites) ? sites : []).find((site: any) => site.name === candidate) || null;
  };
  const existing = await findExisting();
  if (existing) return existing;
  try {
    return await nf(token, 'POST', '/sites', { name: candidate });
  } catch (error: any) {
    // A create may have succeeded even if the response was lost. Reconcile before retrying.
    const recovered = await findExisting().catch(() => null);
    if (recovered) return recovered;
    throw error;
  }
}

export const getSite = (token: string, siteId: string) => nf(token, 'GET', `/sites/${siteId}`);
export const createDeployKey = (token: string) => nf(token, 'POST', '/deploy_keys', {});
// Read-only: Hudby never starts Netlify builds itself — Netlify builds when GitHub receives a push.
export const listDeploys = (token: string, siteId: string) => nf(token, 'GET', `/sites/${siteId}/deploys?per_page=100`);
export const getDeploy = (token: string, siteId: string, deployId: string) => nf(token, 'GET', `/sites/${siteId}/deploys/${deployId}`);

// Links the GitHub repo for continuous deployment — same payload the Netlify CLI sends.
export function linkRepo(token: string, siteId: string, opts: { repo: any; deployKeyId: string; branch: string; cmd: string; dir: string }) {
  const { repo, deployKeyId, branch, cmd, dir } = opts;
  return nf(token, 'PATCH', `/sites/${siteId}`, {
    repo: {
      id: repo.id,
      provider: 'github',
      repo_path: repo.full_name,
      repo_branch: branch,
      allowed_branches: [branch],
      deploy_key_id: deployKeyId,
      base: '',
      dir: dir || '',
      ...(cmd ? { cmd } : {}),
    },
  });
}

// Netlify exposes build output separately from deploy metadata.
export const getDeployLog = (token: string, deployId: string) =>
  nf(token, 'GET', `/deploys/${encodeURIComponent(deployId)}/log`);
