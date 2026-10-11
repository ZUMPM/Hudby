// GitHub REST API helpers (https://docs.github.com/en/rest) — called with the user's own OAuth token.
const GH = 'https://api.github.com';
const TEXT_EXT = /\.(html?|css|js|jsx|ts|tsx|mjs|cjs|json|md|txt|svg|toml|ya?ml|xml)$/i;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export function toBase64(text: string) {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
}

function fromBase64(b64: string) {
  const bin = atob((b64 || '').replace(/\n/g, ''));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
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
export async function createRepo(token: string, name: string, description: string) {
  const me = await gh(token, 'GET', '/user');
  let candidate = name;
  for (let attempt = 0; attempt < 12; attempt++) {
    try {
      return await gh(token, 'POST', '/user/repos', { name: candidate, description, private: true, auto_init: true });
    } catch (e) {
      if (e.status !== 422) throw e;
      const existing = await getRepo(token, `${me.login}/${candidate}`).catch(() => null);
      if (existing?.permissions?.admin && await hasNoCommits(token, existing.full_name)) return existing;
      // timestamp + random keeps each new project's repo unique
      candidate = `${name}-${Date.now().toString(36).slice(-5)}${Math.random().toString(36).slice(2, 5)}`;
    }
  }
  throw new Error('Could not find a free repository name in your GitHub account.');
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
      if (i === 4 || (e.status !== 404 && e.status !== 409)) throw e;
      await sleep(1500);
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

// Current text files in the repo, so the AI edits real code instead of guessing.
export async function readRepoFiles(token: string, fullName: string, branch: string, maxChars = 60000) {
  let tree: any;
  try { tree = await gh(token, 'GET', `/repos/${fullName}/git/trees/${encodeURIComponent(branch)}?recursive=1`); }
  catch { return []; }
  const blobs = (tree?.tree || [])
    .filter((t: any) => t.type === 'blob' && (t.size || 0) < 50000 && TEXT_EXT.test(t.path) && !/^readme\.md$/i.test(t.path))
    .slice(0, 30);
  const out: { path: string; content: string }[] = [];
  for (let i = 0; i < blobs.length; i += 6) {
    const batch = blobs.slice(i, i + 6);
    const results = await Promise.allSettled(batch.map((b: any) => gh(token, 'GET', `/repos/${fullName}/git/blobs/${b.sha}`)));
    results.forEach((r, j) => {
      if (r.status === 'fulfilled') out.push({ path: batch[j].path, content: fromBase64(r.value.content) });
    });
  }
  let total = 0;
  return out.filter((f) => (total += f.content.length) <= maxChars);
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