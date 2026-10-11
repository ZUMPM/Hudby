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

// Shared success-check snippet appended to every execute() code string.
// Throws the real Cloudflare API error message when success is false.
const OK = ' if (!r.success) throw new Error((r.errors && r.errors[0] && r.errors[0].message) || "Cloudflare API error"); return r.result;';

// true when the token works with the Cloudflare MCP server
export async function checkCloudflareToken(serverUrl: string, token: string) {
  try {
    await mcpCallTool(serverUrl, token, 'whoami', {});
    return true;
  } catch {
    return false;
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

// Cloudflare error 8000011: the "Cloudflare Workers and Pages" GitHub app isn't installed (or is broken) for this account.
const CF_GIT_SETUP = 'Cloudflare is not connected to your GitHub account yet (one-time setup). '
  + '1) On GitHub, open Settings → Applications: uninstall "Cloudflare Workers and Pages", then revoke it under Authorized OAuth Apps. '
  + '2) In the Cloudflare dashboard, go to Workers & Pages → Create → Pages → Connect to Git, sign in with GitHub, and choose "All repositories". '
  + 'Then click Continue.';

// Creates a Pages project linked to a GitHub repo via the Cloudflare GitHub app.
// Always uses a random suffix so the name is unique: `${base}-hudby-${random8}`.
// The real API error is thrown directly — no swallowing, no generic "after N attempts".
export async function createPagesProject(serverUrl: string, token: string, accountId: string, opts: {
  name: string; owner: string; repoName: string; branch: string; buildCommand?: string; outputDir?: string;
}) {
  const base = cfProjectName(opts.name).slice(0, 39);
  const candidate = `${base}-hudby-${randomSuffix()}`;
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
  const result = await cfExecute(serverUrl, token, code, accountId).catch((e) => {
    if (/8000011/.test(e.message)) {
      const err = new Error(CF_GIT_SETUP);
      (err as any).code = 'cloudflare_git_setup';
      throw err;
    }
    throw e;
  });
  console.log('[cloudflare] Project created:', candidate, 'subdomain:', result?.subdomain);
  return result;
}

export async function listPagesDeployments(serverUrl: string, token: string, accountId: string, name: string) {
  const safeName = String(name || '').replace(/[^a-z0-9-]/gi, '').toLowerCase();
  return await cfExecute(
    serverUrl, token,
    'async () => { const r = await cloudflare.request({ method: "GET", path: "/accounts/' + accountId + '/pages/projects/' + safeName + '/deployments?per_page=10&sort_by=created_on&sort_order=desc" });' + OK + ' }',
    accountId,
  );
}