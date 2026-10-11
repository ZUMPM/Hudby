// GitHub REST API helpers (https://docs.github.com/en/rest) — called with the user's own OAuth token.
const GH = 'https://api.github.com';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function toBase64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

export function fromBase64(b64: string) {
  const bin = atob((b64 || '').replace(/\n/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

// Exponential backoff with full jitter — used between retried GitHub writes so we never burst.
function backoff(attempt: number, base = 1500, cap = 20000) {
  const exp = Math.min(cap, base * 2 ** attempt);
  return Math.round(exp + Math.random() * exp * 0.3);
}

// GitHub's secondary rate limit is separate from primary quota and targets content-creation bursts.
// It surfaces as HTTP 403 with a "secondary rate limit" message or HTTP 429. We must NOT keep firing
// writes when it trips — we throw a typed error so callers stop and surface a cooldown to the user.
export class GitHubRateLimitError extends Error {
  retryAfter: number;
  isRateLimit = true;
  constructor(retryAfter: number) {
    super(retryAfter > 0
      ? `GitHub is temporarily limiting requests. Your work has been saved — please retry in about ${retryAfter}s.`
      : 'GitHub is temporarily limiting requests. Your work has been saved — please try again shortly.');
    this.retryAfter = retryAfter;
    this.name = 'GitHubRateLimitError';
  }
}

function parseRetryAfter(res: Response): number {
  const ra = res.headers.get('retry-after');
  if (ra) {
    const n = parseInt(ra, 10);
    if (!isNaN(n)) return n;
    const d = new Date(ra);
    if (!isNaN(d.getTime())) return Math.max(1, Math.ceil((d.getTime() - Date.now()) / 1000));
  }
  const reset = res.headers.get('x-ratelimit-reset');
  if (reset) {
    const t = parseInt(reset, 10);
    if (!isNaN(t)) return Math.max(1, t - Math.ceil(Date.now() / 1000));
  }
  return 0;
}

function isSecondaryRateLimit(status: number, data: any): boolean {
  if (status === 429) return true;
  if (status === 403) {
    const msg = String(data?.message || '').toLowerCase();
    return /secondary rate limit|abuse|temporarily blocked|too many requests/i.test(msg);
  }
  return false;
}

export async function gh(token: string, method: string, path: string, body?: any) {
  const res = await fetch(`${GH}${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: 'application/vnd.github+json',
      'X-GitHub-Api-Version': '2022-11-28',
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
    if (isSecondaryRateLimit(res.status, data)) throw new GitHubRateLimitError(parseRetryAfter(res));
    const details = Array.isArray(data?.errors) ? data.errors.map((e: any) => e.message || e.code).filter(Boolean).join('; ') : '';
    const msg = res.status === 401
      ? 'GitHub rejected the saved sign-in. Reconnect GitHub and try again.'
      : `GitHub: ${data?.message || `HTTP ${res.status}`}${details ? ` (${details})` : ''}`;
    const err: any = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

export const getRepo = (token: string, fullName: string) => gh(token, 'GET', `/repos/${fullName}`);

async function hasNoCommits(token: string, fullName: string) {
  try { await gh(token, 'GET', `/repos/${fullName}/commits?per_page=1`); return false; }
  catch (e) { return e.status === 409; }
}

// Creates a private repo in the user's account. If the name is taken by an empty repo
// (left over from an earlier failed attempt), that repo is reused; otherwise a suffix is added.
// auto_init=false so empty repos stay truly empty (no commits) — hasNoCommits then detects them
// reliably on the next attempt, instead of seeing the auto-init commit and treating them as "real".
export async function createRepo(token: string, name: string, description: string) {
  const me = await gh(token, 'GET', '/user');
  let candidate = name;
  let lastError = '';
  for (let attempt = 0; attempt < 6; attempt++) {
    if (attempt > 0) await sleep(backoff(attempt)); // never burst content-creation requests
    try {
      return await gh(token, 'POST', '/user/repos', { name: candidate, description, private: true, auto_init: false });
    } catch (e) {
      if (e.isRateLimit) throw e; // a cooldown means stop creating — never keep firing POST /user/repos
      if (e.status !== 422) throw e;
      lastError = e.message;
      // Idempotency: a repo with this name may already exist from a prior timed-out attempt.
      const existing = await getRepo(token, `${me.login}/${candidate}`).catch(() => null);
      if (existing?.permissions?.admin) {
        // Reuse if empty (no commits) OR if it only has the auto-init commit from old attempts.
        if (await hasNoCommits(token, existing.full_name)) return existing;
        const commits = await gh(token, 'GET', `/repos/${existing.full_name}/commits?per_page=2`).catch(() => null);
        if (Array.isArray(commits) && commits.length <= 1) return existing;
      }
      // Name collides with a real repo — pick a fresh unique name and back off before the next create.
      candidate = `${name}-${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 5)}`;
    }
  }
  throw new Error(`Could not find a free repository name in your GitHub account. Last GitHub error: ${lastError}`);
}

// The Git Data API needs at least one commit — give empty repos an initial README.
export async function ensureInitialized(token: string, fullName: string, title: string) {
  if (!(await hasNoCommits(token, fullName))) return;
  await gh(token, 'PUT', `/repos/${fullName}/contents/README.md`, {
    message: 'Initial commit',
    content: toBase64(`# ${title}\n\nBuilt with Echo AI.\n`),
  });
}

// Commits all files in a single commit: ref → base tree → new tree → commit → move ref.
export async function commitFiles(token: string, fullName: string, branch: string, files: { path: string; content: string }[], message: string) {
  let ref: any;
  for (let i = 0; i < 5; i++) {
    try { ref = await gh(token, 'GET', `/repos/${fullName}/git/ref/heads/${branch}`); break; }
    catch (e) {
      if (e.isRateLimit) throw e;
      if (i === 4 || (e.status !== 404 && e.status !== 409)) throw e;
      await sleep(backoff(i));
    }
  }
  const parentSha = ref.object.sha;
  const parent = await gh(token, 'GET', `/repos/${fullName}/git/commits/${parentSha}`);
  const tree = await gh(token, 'POST', `/repos/${fullName}/git/trees`, {
    base_tree: parent.tree.sha,
    tree: files.map((f) => ({ path: f.path, mode: '100644', type: 'blob', content: f.content })),
  });
  const commit = await gh(token, 'POST', `/repos/${fullName}/git/commits`, { message, tree: tree.sha, parents: [parentSha] });
  await gh(token, 'PATCH', `/repos/${fullName}/git/refs/heads/${branch}`, { sha: commit.sha });
  return commit.sha;
}

// A commit with no file changes. This single push is what makes Netlify deploy the whole change.
export async function emptyCommit(token: string, fullName: string, branch: string, message: string) {
  const ref = await gh(token, 'GET', `/repos/${fullName}/git/ref/heads/${branch}`);
  const parent = await gh(token, 'GET', `/repos/${fullName}/git/commits/${ref.object.sha}`);
  const commit = await gh(token, 'POST', `/repos/${fullName}/git/commits`, { message, tree: parent.tree.sha, parents: [ref.object.sha] });
  await gh(token, 'PATCH', `/repos/${fullName}/git/refs/heads/${branch}`, { sha: commit.sha });
  return commit.sha;
}

export async function addDeployKey(token: string, fullName: string, publicKey: string) {
  try {
    await gh(token, 'POST', `/repos/${fullName}/keys`, { title: 'Netlify Deploy Key', key: publicKey, read_only: true });
  } catch (e) {
    if (!/already in use/i.test(e.message)) throw e;
  }
}

export async function addWebhook(token: string, fullName: string, url: string) {
  const hooks = await gh(token, 'GET', `/repos/${fullName}/hooks?per_page=100`).catch(() => []);
  if ((hooks || []).some((h: any) => h.config?.url === url)) return;
  try {
    await gh(token, 'POST', `/repos/${fullName}/hooks`, {
      name: 'web',
      config: { url, content_type: 'json' },
      events: ['push', 'pull_request', 'delete'],
      active: true,
    });
  } catch (e) {
    if (!/already exists/i.test(e.message)) throw e;
  }
}