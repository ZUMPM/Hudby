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

type GitHubApiError = Error & { status?: number; code?: string; isRateLimit?: boolean };

function isGitHubApiError(error: unknown): error is GitHubApiError {
  return error instanceof Error && ("status" in error || "code" in error || "isRateLimit" in error);
}

// GitHub's secondary rate limit is separate from primary quota and targets content-creation bursts.
// It surfaces as HTTP 403 with a "secondary rate limit" message or HTTP 429. We must NOT keep firing
// writes when it trips — we throw a typed error so callers stop and surface a cooldown to the user.
export class GitHubRateLimitError extends Error {
  retryAfter: number;
  code: string;
  isRateLimit = true;
  constructor(retryAfter: number) {
    super(retryAfter > 0
      ? `GitHub is temporarily limiting requests. Hudby stopped sending requests to protect your repository. Please retry in about ${retryAfter}s.`
      : 'GitHub is temporarily limiting requests. Hudby stopped sending requests to protect your repository. Please try again shortly.');
    this.retryAfter = retryAfter;
    this.code = 'github_rate_limit';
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

function isRateLimit(status: number, data: any, res: Response): boolean {
  if (status === 429) return true;
  if (status !== 403) return false;
  const msg = String(data?.message || '').toLowerCase();
  return res.headers.get('x-ratelimit-remaining') === '0' ||
    /secondary rate limit|api rate limit exceeded|abuse|temporarily blocked|too many requests/i.test(msg);
}

function requestDelay(res: Response, attempt: number): number {
  const retryAfter = parseRetryAfter(res);
  if (retryAfter > 0) return retryAfter * 1000;
  return Math.min(8000, 500 * (2 ** attempt)) + Math.floor(Math.random() * 300);
}

// Reads are safe to retry. Writes are deliberately not retried automatically because a timeout
// can happen after GitHub has accepted the mutation; callers must reconcile before retrying.
export async function gh(token: string, method: string, path: string, body?: any) {
  const isRead = method.toUpperCase() === 'GET' || method.toUpperCase() === 'HEAD';
  const maxAttempts = isRead ? 3 : 1;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    let res: Response;
    try {
      res = await fetch(`${GH}${path}`, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          'User-Agent': 'hudby',
          ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(30000),
      });
    } catch (e: any) {
      if (isRead && attempt < maxAttempts - 1) {
        await sleep(Math.min(8000, 500 * (2 ** attempt)) + Math.floor(Math.random() * 300));
        continue;
      }
      const err: any = new Error(`GitHub network request failed: ${e?.message || 'connection error'}. Your repository was not changed by this request.`);
      err.code = 'github_network';
      throw err;
    }

    const text = await res.text();
    let data: any = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = text; }

    if (!res.ok) {
      if (isRateLimit(res.status, data, res)) {
        const retryAfter = parseRetryAfter(res);
        throw new GitHubRateLimitError(retryAfter);
      }
      if (isRead && attempt < maxAttempts - 1 && [408, 500, 502, 503, 504].includes(res.status)) {
        await sleep(requestDelay(res, attempt));
        continue;
      }
      const details = Array.isArray(data?.errors) ? data.errors.map((e: any) => e.message || e.code).filter(Boolean).join('; ') : '';
      const msg = res.status === 401
        ? 'GitHub rejected the saved sign-in. Reconnect GitHub and try again.'
        : `GitHub: ${data?.message || `HTTP ${res.status}`}${details ? ` (${details})` : ''}`;
      const err: any = new Error(msg);
      err.status = res.status;
      err.code = res.status === 404 ? 'github_not_found' : res.status === 409 || res.status === 422 ? 'github_conflict' : undefined;
      throw err;
    }
    return data;
  }
  throw new Error('GitHub request failed after retries.');
}

export const getRepo = (token: string, fullName: string) => gh(token, 'GET', `/repos/${fullName}`);
export const getRepoHeadSha = async (token: string, fullName: string, branch: string) => {
  const ref = await gh(token, 'GET', `/repos/${fullName}/git/ref/heads/${encodeURIComponent(branch)}`);
  return String(ref?.object?.sha || '');
};

async function hasNoCommits(token: string, fullName: string) {
  try { await gh(token, 'GET', `/repos/${fullName}/commits?per_page=1`); return false; }
  catch (error: unknown) {
    if (isGitHubApiError(error) && error.status === 409) return true;
    throw error;
  }
}

// Sanitizes a user/project name into a valid GitHub repo name (lowercase, hyphens, alnum).
function sanitizeRepoName(name: string) {
  const base = String(name || 'echo-site')
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40);
  return base || 'echo-site';
}

// Short random suffix so the name is unique without searching for existing repos.
function randomSuffix() {
  return `${Date.now().toString(36).slice(-4)}${Math.random().toString(36).slice(2, 5)}`;
}

// Creates a private repo with a sanitized name + random suffix. Never searches for existing
// repo names — the random suffix makes collisions effectively impossible, so we just retry
// with a fresh suffix on the rare 422 collision. auto_init=false keeps the repo empty until
// ensureInitialized seeds the first commit.
export async function createRepo(token: string, name: string, description: string, projectId?: string) {
  const base = sanitizeRepoName(name);
  // A stable project-derived suffix makes retries idempotent without searching or reusing
  // unrelated repositories. The marker proves that a same-name repo belongs to this project.
  const suffix = String(projectId || '').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(-8) || randomSuffix();
  const candidate = `${base}-${suffix}`;
  const marker = projectId ? `[hudby-project:${projectId}]` : '[hudby-project:legacy]';
  const repoDescription = `${marker} ${String(description || '').slice(0, 260)}`;
  const account = await gh(token, 'GET', '/user');
  const fullName = `${account.login}/${candidate}`;

  try {
    const existing = await getRepo(token, fullName);
    if (String(existing.description || '').includes(marker)) return existing;
    throw new Error(`A GitHub repository named ${candidate} already exists but is not owned by this Hudby project. No existing repository was changed.`);
  } catch (error: any) {
    if (error?.status !== 404 && error?.code !== 'github_not_found') throw error;
  }

  try {
    return await gh(token, 'POST', '/user/repos', {
      name: candidate, description: repoDescription, private: true, auto_init: false,
    });
  } catch (error: any) {
    // A POST can time out after GitHub accepted it. Reconcile by exact name + ownership marker
    // rather than issuing another create request or generating a second repository.
    if (error?.isRateLimit) throw error;
    const recovered = await getRepo(token, fullName).catch(() => null);
    if (recovered && String(recovered.description || '').includes(marker)) return recovered;
    throw error;
  }
}

// The Git Data API needs at least one commit — give empty repos an initial README.
export async function ensureInitialized(token: string, fullName: string, title: string) {
  if (!(await hasNoCommits(token, fullName))) return;
  await gh(token, 'PUT', `/repos/${fullName}/contents/README.md`, {
    message: 'Initial commit',
    content: toBase64(`# ${title}\n\nBuilt with Hudby.\n`),
  });
}

// Commits all files in a single commit: ref → base tree → new tree → commit → move ref.
export async function commitFiles(token: string, fullName: string, branch: string, files: { path: string; content?: string; delete?: boolean }[], message: string) {
  let ref: any;
  for (let i = 0; i < 5; i++) {
    try { ref = await gh(token, 'GET', `/repos/${fullName}/git/ref/heads/${encodeURIComponent(branch)}`); break; }
    catch (error: unknown) {
      if (isGitHubApiError(error) && error.isRateLimit) throw error;
      const status = isGitHubApiError(error) ? error.status : undefined;
      if (i === 4 || (status !== 404 && status !== 409)) throw error;
      await sleep(backoff(i));
    }
  }
  if (!Array.isArray(files) || !files.length) throw new Error('There are no file changes to commit.');
  const seen = new Set<string>();
  for (const file of files) {
    const path = String(file.path || '').replace(/\\/g, '/');
    if (!path || path.startsWith('/') || path.split('/').some((part) => !part || part === '.' || part === '..') || path.startsWith('.git/')) {
      throw new Error(`Unsafe repository path: ${file.path}`);
    }
    if (seen.has(path)) throw new Error(`Duplicate file in commit: ${path}`);
    if (!file.delete && typeof file.content !== 'string') throw new Error(`Missing content for ${path}`);
    seen.add(path);
  }
  const parentSha = ref.object.sha;
  const parent = await gh(token, 'GET', `/repos/${fullName}/git/commits/${parentSha}`);
  const tree = await gh(token, 'POST', `/repos/${fullName}/git/trees`, {
    base_tree: parent.tree.sha,
    tree: files.map((f) => f.delete
      ? ({ path: f.path, mode: '100644', type: 'blob', sha: null })
      : ({ path: f.path, mode: '100644', type: 'blob', content: f.content })),
  });
  const commit = await gh(token, 'POST', `/repos/${fullName}/git/commits`, { message, tree: tree.sha, parents: [parentSha] });
  // Reconcile the branch before moving it. Never overwrite a commit pushed by the user
  // or another Hudby task while this build was generating files.
  const latest = await gh(token, 'GET', `/repos/${fullName}/git/ref/heads/${encodeURIComponent(branch)}`);
  if (latest?.object?.sha !== parentSha) {
    const err: any = new Error('The GitHub branch changed while Hudby was preparing this update. Your existing work was preserved; continue again to rebuild against the latest version.');
    err.code = 'github_branch_changed';
    err.status = 409;
    throw err;
  }
  await gh(token, 'PATCH', `/repos/${fullName}/git/refs/heads/${encodeURIComponent(branch)}`, { sha: commit.sha, force: false });
  return commit.sha;
}

// A commit with no file changes. This single push is what makes Netlify deploy the whole change.
export async function findTaskCommit(token: string, fullName: string, branch: string, taskId: string): Promise<string | null> {
  const commits = await gh(token, 'GET', `/repos/${fullName}/commits?sha=${encodeURIComponent(branch)}&per_page=50`);
  const marker = `[hudby-task:${taskId}]`;
  const match = (commits || []).find((commit: any) => String(commit.commit?.message || '').includes(marker));
  return match?.sha || null;
}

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
  } catch (error: unknown) {
    if (!(error instanceof Error) || !/already in use/i.test(error.message)) throw error;
  }
}

// Lists recent commits on the branch — message, date, author for the history dropdown.
export async function listCommits(token: string, fullName: string, branch: string, perPage = 20) {
  const data = await gh(token, 'GET', `/repos/${fullName}/commits?sha=${encodeURIComponent(branch)}&per_page=${perPage}`);
  return (data || []).map((c: any) => ({
    sha: c.sha,
    short_sha: String(c.sha || '').slice(0, 7),
    message: String(c.commit?.message || '').split('\n')[0],
    date: c.commit?.author?.date || c.commit?.committer?.date || '',
    author: c.commit?.author?.name || c.author?.login || '',
  }));
}

// Creates a new commit on top of HEAD whose tree matches the target commit.
// This preserves history (no force-push) and triggers the hosting provider to deploy.
export async function revertToCommit(token: string, fullName: string, branch: string, targetSha: string, message?: string) {
  const targetCommit = await gh(token, 'GET', `/repos/${fullName}/git/commits/${targetSha}`);
  const ref = await gh(token, 'GET', `/repos/${fullName}/git/ref/heads/${branch}`);
  const headSha = ref.object.sha;
  const msg = message || `Revert to ${String(targetSha).slice(0, 7)}`;
  const newCommit = await gh(token, 'POST', `/repos/${fullName}/git/commits`, {
    message: msg,
    tree: targetCommit.tree.sha,
    parents: [headSha],
  });
  await gh(token, 'PATCH', `/repos/${fullName}/git/refs/heads/${branch}`, { sha: newCommit.sha });
  return newCommit.sha;
}

export async function addWebhook(token: string, fullName: string, url: string) {
  const hooks = await gh(token, 'GET', `/repos/${fullName}/hooks?per_page=100`);
  if ((hooks || []).some((h: any) => h.config?.url === url)) return;
  try {
    await gh(token, 'POST', `/repos/${fullName}/hooks`, {
      name: 'web',
      config: { url, content_type: 'json' },
      events: ['push', 'pull_request', 'delete'],
      active: true,
    });
  } catch (error: unknown) {
    if (!(error instanceof Error) || !/already exists/i.test(error.message)) throw error;
  }
}