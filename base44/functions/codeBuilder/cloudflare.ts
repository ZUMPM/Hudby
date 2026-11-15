// Cloudflare Pages operations via the Cloudflare MCP server's execute() tool.
// The MCP OAuth token doesn't work with the REST API directly (error 6003/6111),
// so we route all Cloudflare API calls through the MCP server's Code Mode execute() tool.
// The user grants permissions through Cloudflare's OAuth consent screen — no manual API token needed.
import { mcpCallTool } from '../../shared/mcpClient.ts';

// Parse an MCP tool/call result: content[0].text holds the JSON response from the code.
function parseToolResult(result: any): any {
  if (result?.isError) {
    const text = result?.content?.[0]?.text || 'Unknown error';
    throw new Error(`Cloudflare: ${text}`);
  }
  if (result?.content?.[0]?.text) {
    try { return JSON.parse(result.content[0].text); }
    catch { return result.content[0].text; }
  }
  return result;
}

// Call the MCP server's execute() tool with JavaScript code.
// The code checks r.success and throws on failure so the caller gets the real API error.
async function cfExecute(serverUrl: string, token: string, code: string, accountId?: string): Promise<any> {
  const result = await mcpCallTool(serverUrl, token, 'execute', {
    code,
    ...(accountId ? { account_id: accountId } : {}),
  });
  return parseToolResult(result);
}

const cfWait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const isTransientCfError = (error: any) =>
  /\b(?:429|500|502|503|504)\b|internal server error|temporarily unavailable|upstream|ECONNRESET|fetch failed|timed? ?out|timeout/i.test(String(error?.message || error));

// Shared success-check snippet appended to every execute() code string.
// Throws the real Cloudflare API error message when success is false.
const OK = ' if (!r.success) throw new Error((r.errors && r.errors[0] && r.errors[0].message) || "Cloudflare API error"); return r.result;';

// true when the token works with the Cloudflare MCP server
export async function checkCloudflareToken(serverUrl: string, token: string) {
  try {
    await mcpCallTool(serverUrl, token, 'whoami', {});
    return true;
  } catch (error: any) {
    const message = String(error?.message || error || '');
    if (/\b401\b|\b403\b|unauthori[sz]ed|forbidden|invalid[_ ]token/i.test(message)) return false;
    throw error;
  }
}

// Cloudflare Pages needs an account ID for all project operations.
export async function getAccountId(serverUrl: string, token: string) {
  const accounts = await cfExecute(serverUrl, token, 'async () => { const r = await cloudflare.request({ method: "GET", path: "/accounts" });' + OK + ' }');
  if (!accounts?.length) throw new Error('No Cloudflare accounts found for this token.');
  return accounts[0].id;
}

// Cloudflare Pages project names: lowercase, alphanumeric, hyphens, max 54 chars.
function cfProjectName(name: string) {
  return (name || 'echo-site').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 54) || 'echo-site';
}

// 8-char random suffix — 36^8 ≈ 2.8 trillion combinations, effectively never collides.
function randomSuffix() {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789';
  let s = '';
  for (let i = 0; i < 8; i++) s += chars[Math.floor(Math.random() * chars.length)];
  return s;
}

// Retry transient Cloudflare errors (network blips, 8000000, 5xx) with backoff.
// Auth/setup errors (8000011 → git setup) are not transient and bubble up immediately.
async function cfRetry<T>(fn: () => Promise<T>, attempts = 3): Promise<T> {
  let lastErr: any;
  for (let i = 0; i < attempts; i++) {
    try { return await fn(); }
    catch (e: any) {
      lastErr = e;
      if (e.code === 'cloudflare_git_setup' || e.code === 'cloudflare_git_reinstall') throw e;
      const transient = /8000000|network|timeout|5\d{2}|econnreset|etimedout|fetch failed/i.test(e.message || '');
      if (!transient || i === attempts - 1) throw e;
      await new Promise(r => setTimeout(r, 1000 * Math.pow(2, i)));
    }
  }
  throw lastErr;
}

// Cloudflare error 8000011 has two causes, told apart by the Git accounts Cloudflare has on file:
// none → GitHub was never linked from the Cloudflare side (installing the app on GitHub alone doesn't register it);
// some → a link exists but is broken and needs a clean reinstall.
const CF_GIT_SETUP = 'Cloudflare can\'t see your GitHub account yet. Installing the app on GitHub isn\'t enough: connect GitHub from the Cloudflare dashboard (Workers & Pages → Create → Pages → Import an existing Git repository), then click Continue.';
const CF_GIT_REINSTALL = 'Cloudflare has a GitHub link on file, but it is broken (Cloudflare error 8000011). Uninstall and revoke the Cloudflare app on GitHub, reconnect it from the Cloudflare dashboard, then click Continue.';

// Git accounts (GitHub/GitLab) linked to this Cloudflare account — what the dashboard shows under "Connect to Git".
async function listGitConnections(serverUrl: string, token: string, accountId: string) {
  return await cfExecute(serverUrl, token, 'async () => { const r = await cloudflare.request({ method: "GET", path: "/accounts/' + accountId + '/pages/connections" });' + OK + ' }', accountId);
}

// Cloudflare's Pages list APIs support page/per_page pagination. Keep page sizes
// conservative: the previous per_page=100 request is rejected by the API/MCP schema.
export function pagesProjectListPath(accountId: string, page = 1, perPage = 10) {
  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const safePerPage = Math.max(1, Math.min(10, Math.floor(Number(perPage) || 10)));
  return `/accounts/${encodeURIComponent(accountId)}/pages/projects?page=${safePage}&per_page=${safePerPage}`;
}

export function pagesDeploymentListPath(accountId: string, name: string, page = 1, perPage = 10) {
  const safeName = String(name || '').replace(/[^a-z0-9-]/gi, '').toLowerCase();
  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const safePerPage = Math.max(1, Math.min(10, Math.floor(Number(perPage) || 10)));
  return `/accounts/${encodeURIComponent(accountId)}/pages/projects/${safeName}/deployments?page=${safePage}&per_page=${safePerPage}`;
}

export function pagesDeploymentHistoryLogsPath(accountId: string, name: string, deploymentId: string) {
  const safeName = String(name || '').replace(/[^a-z0-9-]/gi, '').toLowerCase();
  const safeDeploymentId = encodeURIComponent(String(deploymentId || ''));
  return `/accounts/${encodeURIComponent(accountId)}/pages/projects/${safeName}/deployments/${safeDeploymentId}/history/logs`;
}

// Looks up all Pages project list pages so retries do not create duplicates even
// when the target project is not on the first page.
async function findPagesProject(serverUrl: string, token: string, accountId: string, name: string) {
  const allProjects: any[] = [];
  for (let page = 1; page <= 50; page++) {
    const projects = await cfExecute(
      serverUrl, token,
      'async () => { const r = await cloudflare.request({ method: "GET", path: "' + pagesProjectListPath(accountId, page) + '" });' + OK + ' }',
      accountId,
    );
    const items = Array.isArray(projects) ? projects : [];
    allProjects.push(...items);
    if (items.length < 10) break;
  }
  return allProjects.find((project: any) => project.name === name) || null;
}

// Creates a Pages project linked to a GitHub repo via the Cloudflare GitHub app.
// Always uses a random suffix so the name is unique: `${base}-hudby-${random8}`.
// The real API error is thrown directly — no swallowing, no generic "after N attempts".
export async function createPagesProject(serverUrl: string, token: string, accountId: string, opts: {
  name: string; owner: string; repoName: string; branch: string; projectId?: string; buildCommand?: string; outputDir?: string;
}) {
  const base = cfProjectName(opts.name).slice(0, 39);
  // Stable name per Hudby project: a retried or concurrent link operation finds the same resource.
  const suffix = String(opts.projectId || '').replace(/[^a-z0-9]/gi, '').toLowerCase().slice(-8) || randomSuffix();
  const candidate = `${base}-hudby-${suffix}`;
  const body = {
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
  };
  // Account ID is interpolated directly into the path — no reliance on MCP variable injection.
  const code = 'async () => { const r = await cloudflare.request({ method: "POST", path: "/accounts/' + accountId + '/pages/projects", body: ' + JSON.stringify(body) + ' });' + OK + ' }';
  console.log('[cloudflare] Creating Pages project:', candidate, 'account:', accountId);
  const existing = await findPagesProject(serverUrl, token, accountId, candidate);
  if (existing) return existing;

  let result: any = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      result = await cfExecute(serverUrl, token, code, accountId);
      break;
    } catch (e: any) {
      // A timed-out/500 create can still have succeeded. Reconcile the stable name first.
      const recovered = await findPagesProject(serverUrl, token, accountId, candidate).catch(() => null);
      if (recovered) { result = recovered; break; }
      if (/8000011/.test(String(e?.message || e))) {
        const linked = await listGitConnections(serverUrl, token, accountId).catch(() => null);
        const broken = Array.isArray(linked) && linked.length > 0;
        console.log('[cloudflare] 8000011 — Git accounts on file:', Array.isArray(linked) ? linked.length : 'unknown');
        const err: any = new Error(broken ? CF_GIT_REINSTALL : CF_GIT_SETUP);
        err.code = broken ? 'cloudflare_git_reinstall' : 'cloudflare_git_setup';
        err.status = 400;
        throw err;
      }
      if (!isTransientCfError(e) || attempt === 2) throw e;
      console.warn('[cloudflare] transient Pages project create failure; retrying', {
        attempt: attempt + 1,
        error: String(e?.message || e).slice(0, 220),
      });
      await cfWait(500 * (attempt + 1));
    }
  }
  if (!result) throw new Error('Cloudflare Pages project creation did not return a project after retrying.');
  console.log('[cloudflare] Project created:', candidate, 'subdomain:', result?.subdomain);
  return result;
}

// Fetches build logs for a specific Cloudflare Pages deployment.
export async function getDeploymentLogs(serverUrl: string, token: string, accountId: string, name: string, deploymentId: string) {
  return await cfExecute(
    serverUrl, token,
    'async () => { const r = await cloudflare.request({ method: "GET", path: "' + pagesDeploymentHistoryLogsPath(accountId, name, deploymentId) + '" });' + OK + ' }',
    accountId,
  );
}

export async function listPagesDeployments(serverUrl: string, token: string, accountId: string, name: string) {
  const allDeployments: any[] = [];
  for (let page = 1; page <= 5; page++) {
    const deployments = await cfExecute(
      serverUrl, token,
      'async () => { const r = await cloudflare.request({ method: "GET", path: "' + pagesDeploymentListPath(accountId, name, page) + '" });' + OK + ' }',
      accountId,
    );
    const items = Array.isArray(deployments) ? deployments : [];
    allDeployments.push(...items);
    if (items.length < 10) break;
  }
  return allDeployments;
}

// Explicitly starts a Git-integrated Pages build from the selected branch.
// Cloudflare's project-creation endpoint can link GitHub without queuing the first build.
export async function createPagesDeployment(
  serverUrl: string,
  token: string,
  accountId: string,
  projectName: string,
  branch: string,
  commitSha: string,
) {
  const path = `/accounts/${encodeURIComponent(accountId)}/pages/projects/${encodeURIComponent(projectName)}/deployments`;
  const code = 'async () => { const form = new FormData(); ' +
    'form.append("branch", ' + JSON.stringify(branch) + '); ' +
    'form.append("commit_hash", ' + JSON.stringify(commitSha) + '); ' +
    'form.append("commit_dirty", "false"); ' +
    'form.append("commit_message", "Deploy existing GitHub repository via Hudby"); ' +
    'const r = await cloudflare.request({ method: "POST", path: ' + JSON.stringify(path) + ', body: form });' +
    OK +
    ' }';
  const findExisting = async () => {
    const deployments = await listPagesDeployments(serverUrl, token, accountId, projectName).catch(() => []);
    return deployments.find((deployment: any) => {
      const metadata = deployment?.deployment_trigger?.metadata || deployment?.source || {};
      return String(metadata.commit_hash || metadata.commitHash || deployment?.commit_hash || '') === commitSha;
    }) || null;
  };
  const existing = await findExisting();
  if (existing) return existing;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await cfExecute(serverUrl, token, code, accountId);
    } catch (error: any) {
      const recovered = await findExisting();
      if (recovered) return recovered;
      if (!isTransientCfError(error) || attempt === 2) throw error;
      console.warn('[cloudflare] transient Pages deployment create failure; retrying', {
        attempt: attempt + 1,
        error: String(error?.message || error).slice(0, 220),
      });
      await cfWait(600 * (attempt + 1));
    }
  }
  throw new Error('Cloudflare Pages deployment did not return a deployment after retrying.');
}
