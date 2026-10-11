// Cloudflare Pages API helpers (https://developers.cloudflare.com/pages/configuration/api/)
// Called with the user's own Cloudflare API token (obtained via the Cloudflare OAuth connector).
const CF = 'https://api.cloudflare.com/client/v4';

export async function cf(token: string, method: string, path: string, body?: any) {
  const res = await fetch(`${CF}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(30000),
  });
  const text = await res.text();
  let data: any = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = text; }
  if (!res.ok || (data && data.success === false)) {
    const errors = data?.errors?.map((e: any) => e.message).filter(Boolean).join('; ') || '';
    const msg = res.status === 401
      ? 'Cloudflare rejected the saved sign-in. Reconnect Cloudflare and try again.'
      : `Cloudflare: ${errors || data?.message || `HTTP ${res.status}`}`;
    const err: any = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data?.result ?? data;
}

// true when the token works with the Cloudflare API
export async function checkCloudflareToken(token: string) {
  try { await cf(token, 'GET', '/user/tokens/verify'); return true; }
  catch (e) { return !(e.status === 401 || e.status === 403); }
}

// Cloudflare Pages needs an account ID for all project operations.
export async function getAccountId(token: string) {
  const accounts = await cf(token, 'GET', '/accounts');
  if (!accounts?.length) throw new Error('No Cloudflare accounts found for this token.');
  return accounts[0].id;
}

// Cloudflare Pages project names: lowercase, alphanumeric, hyphens, max 54 chars.
function cfProjectName(name: string) {
  return (name || 'echo-site').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 54) || 'echo-site';
}

// Creates a Pages project linked to a GitHub repo via the Cloudflare GitHub app.
// The GitHub app must be installed on the user's GitHub account first (one-time setup in Cloudflare dashboard).
export async function createPagesProject(token: string, accountId: string, opts: {
  name: string; owner: string; repoName: string; branch: string; buildCommand?: string; outputDir?: string;
}) {
  const base = cfProjectName(opts.name);
  const rand = () => Math.random().toString(36).slice(2, 6);
  for (const candidate of [base, `${base}-${rand()}`, `${base}-${rand()}`]) {
    try {
      return await cf(token, 'POST', `/accounts/${accountId}/pages/projects`, {
        name: candidate,
        production_branch: opts.branch,
        source: {
          type: 'github',
          config: {
            owner: opts.owner,
            repo_name: opts.repoName,
            production_branch: opts.branch,
            pr_comments_enabled: true,
          },
        },
        build_config: opts.buildCommand ? {
          build_command: opts.buildCommand,
          destination_dir: opts.outputDir || '',
        } : {},
      });
    } catch (e) {
      // 8000011 = project name already exists — try another name
      if (!/8000011|already exists/i.test(e.message)) throw e;
    }
  }
  throw new Error('Could not create a Cloudflare Pages project — the name may already be taken.');
}

export const getPagesProject = (token: string, accountId: string, name: string) =>
  cf(token, 'GET', `/accounts/${accountId}/pages/projects/${name}`);

export const listPagesDeployments = (token: string, accountId: string, name: string) =>
  cf(token, 'GET', `/accounts/${accountId}/pages/projects/${name}/deployments?per_page=10&sort_by=created_on&sort_order=desc`);