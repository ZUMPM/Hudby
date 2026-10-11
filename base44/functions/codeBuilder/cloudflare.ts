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
// accountId is injected into the code's scope by the MCP server when account_id is passed.
async function cfExecute(serverUrl: string, token: string, code: string, accountId?: string): Promise<any> {
  const result = await mcpCallTool(serverUrl, token, 'execute', {
    code,
    ...(accountId ? { account_id: accountId } : {}),
  });
  return parseToolResult(result);
}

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
  const accounts = await cfExecute(serverUrl, token, 'async () => { const r = await cloudflare.request({ method: "GET", path: "/accounts" }); return r.result; }');
  if (!accounts?.length) throw new Error('No Cloudflare accounts found for this token.');
  return accounts[0].id;
}

// Cloudflare Pages project names: lowercase, alphanumeric, hyphens, max 54 chars.
function cfProjectName(name: string) {
  return (name || 'echo-site').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 54) || 'echo-site';
}

// Creates a Pages project linked to a GitHub repo via the Cloudflare GitHub app.
// The GitHub app must be installed on the user's GitHub account first (one-time setup in Cloudflare dashboard).
export async function createPagesProject(serverUrl: string, token: string, accountId: string, opts: {
  name: string; owner: string; repoName: string; branch: string; buildCommand?: string; outputDir?: string;
}) {
  const base = cfProjectName(opts.name);
  const rand = () => Math.random().toString(36).slice(2, 6);
  for (const candidate of [base, `${base}-${rand()}`, `${base}-${rand()}`]) {
    try {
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
      return await cfExecute(
        serverUrl, token,
        'async () => { const r = await cloudflare.request({ method: "POST", path: "/accounts/" + accountId + "/pages/projects", body: ' + JSON.stringify(body) + ' }); return r.result; }',
        accountId,
      );
    } catch (e) {
      // 8000011 = project name already exists — try another name
      if (!/8000011|already exists/i.test(e.message)) throw e;
    }
  }
  throw new Error('Could not create a Cloudflare Pages project — the name may already be taken.');
}

export async function listPagesDeployments(serverUrl: string, token: string, accountId: string, name: string) {
  return await cfExecute(
    serverUrl, token,
    'async () => { const r = await cloudflare.request({ method: "GET", path: "/accounts/" + accountId + "/pages/projects/' + name + '/deployments?per_page=10&sort_by=created_on&sort_order=desc" }); return r.result; }',
    accountId,
  );
}