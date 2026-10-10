import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { mcpCallTool, refreshAccessToken } from '../../shared/mcpClient.ts';

// ─── Credential helpers ───

async function getCredentials(base44, connectionId: string) {
  const page = await base44.asServiceRole.entities.ConnectorCredentials.filter(
    { connection_id: connectionId },
    { limit: 1 }
  );
  return page.items?.[0] || null;
}

async function refreshTokenIfNeeded(base44, cred: any) {
  if (!cred.token_expires_at || !cred.refresh_token) return cred;
  const expires = new Date(cred.token_expires_at);
  if (expires.getTime() - Date.now() > 5 * 60 * 1000) return cred;
  try {
    const refreshed = await refreshAccessToken(cred.auth_metadata, cred.refresh_token, cred.client_id, cred.client_secret);
    const newExpires = refreshed.expires_in ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString() : null;
    await base44.asServiceRole.entities.ConnectorCredentials.update(cred.id, {
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token || cred.refresh_token,
      token_expires_at: newExpires,
    });
    return { ...cred, access_token: refreshed.access_token };
  } catch { return cred; }
}

async function callMcpTool(base44, connection: any, toolName: string, args: any) {
  const cred = await getCredentials(base44, connection.id);
  if (!cred) throw new Error(`Credentials not found for ${connection.provider_name}`);
  const refreshedCred = await refreshTokenIfNeeded(base44, cred);
  const authHeader = cred.auth_header || `Bearer ${refreshedCred.access_token}`;
  return await mcpCallTool(connection.provider_url, '', toolName, args, authHeader);
}

// ─── Tool discovery ───

function findToolByName(tools: any[], patterns: string[][]) {
  for (const pattern of patterns) {
    const found = tools.find(t => {
      const name = t.name.toLowerCase();
      return pattern.every(kw => name.includes(kw.toLowerCase()));
    });
    if (found) return found;
  }
  return null;
}

async function findConnection(base44, userId: string, providerId: string) {
  const page = await base44.entities.ConnectorConnection.filter(
    { user_id: userId, status: 'connected' },
    { limit: 50 }
  );
  return (page.items || []).find(c => c.provider_id === providerId || c.provider_id.includes(providerId)) || null;
}

// ─── Main handler ───

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const { action } = body;

    switch (action) {

      // ─── Get user's connected services ───
      case 'get_state': {
        const connPage = await base44.entities.ConnectorConnection.filter(
          { user_id: user.id, status: 'connected' },
          { limit: 50 }
        );
        const connections = connPage.items || [];
        const findP = (id: string) => connections.find(c => c.provider_id === id || c.provider_id.includes(id));
        const summarize = (c: any) => c ? { id: c.id, name: c.provider_name, tools: (c.tools || []).map(t => t.name) } : null;

        return Response.json({
          connections: {
            github: summarize(findP('github')),
            netlify: summarize(findP('netlify')),
            aws: summarize(findP('aws')),
            supabase: summarize(findP('supabase')),
            stripe: summarize(findP('stripe')),
            paypal: summarize(findP('paypal')),
            zapier: summarize(findP('zapier')),
          },
        });
      }

      // ─── Plan a project (new or modification) ───
      case 'plan': {
        const { prompt, project_id, hosting_provider } = body;
        if (!prompt) return Response.json({ error: 'No prompt provided' }, { status: 400 });

        let existingProject = null;
        let existingFiles: string[] = [];
        if (project_id) {
          const projPage = await base44.entities.CodeProject.filter({ id: project_id }, { limit: 1 });
          existingProject = projPage.items?.[0];
          if (existingProject) {
            existingFiles = (existingProject.files || []).map(f => f.path);
          }
        }

        const planPrompt = `You are an expert full-stack developer planning a web application build.

${existingProject ? `EXISTING PROJECT: ${existingProject.title}
Framework: ${existingProject.framework}
Repository: ${existingProject.repo_name}
Existing files: ${existingFiles.join(', ')}

The user wants to modify this existing project. Determine which files need to be created or modified to accomplish the request.` : ''}

USER REQUEST: "${prompt}"
HOSTING PROVIDER: ${hosting_provider || 'netlify'}

Create a complete project plan. Choose the most appropriate framework based on the requirements:
- For a simple website or landing page: React + Vite + Tailwind CSS
- For an app with API routes or SSR: Next.js
- For an app with authentication/database: note that Supabase will be used (React + Vite + Tailwind + Supabase)
- For an app with payments: note which payment provider (Stripe or PayPal) will be used

Return a JSON object with:
- project_name: Clean, human-readable project name
- repo_name: GitHub-compatible repo name (lowercase, hyphens, no spaces, max 40 chars)
- framework: The framework you chose
- description: One-sentence description of what will be built
- files: Array of {path, purpose} for EVERY file needed to build a working application
- build_command: Build command (e.g., "npm run build" or "vite build")
- output_dir: Build output directory (e.g., "dist" or "build")
- env_vars: Array of {name, description} for environment variables the app needs
- summary: Brief explanation of your approach and key assumptions

For the file list, include:
- package.json with all needed dependencies
- Build config files (vite.config.js, tailwind.config.js, postcss.config.js)
- index.html
- Source entry point (src/main.jsx)
- Main app component (src/App.jsx)
- Styles (src/index.css with Tailwind directives)
- All page and component files
- Any API route files if needed

Do NOT include: node_modules, lock files, .git, dist, build
Keep each file purpose concise (max 10 words).`;

        const res = await base44.integrations.Core.InvokeLLM({
          prompt: planPrompt,
          response_json_schema: {
            type: "object",
            properties: {
              project_name: { type: "string" },
              repo_name: { type: "string" },
              framework: { type: "string" },
              description: { type: "string" },
              files: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    path: { type: "string" },
                    purpose: { type: "string" }
                  }
                }
              },
              build_command: { type: "string" },
              output_dir: { type: "string" },
              env_vars: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    name: { type: "string" },
                    description: { type: "string" }
                  }
                }
              },
              summary: { type: "string" }
            }
          }
        });

        return Response.json({ plan: res, existing_project: existingProject });
      }

      // ─── Create a GitHub repository ───
      case 'create_repo': {
        const { repo_name, description, github_connection_id } = body;
        if (!repo_name) return Response.json({ error: 'repo_name is required' }, { status: 400 });

        const connPage = await base44.entities.ConnectorConnection.filter(
          { id: github_connection_id, user_id: user.id, status: 'connected' },
          { limit: 1 }
        );
        const conn = connPage.items?.[0];
        if (!conn) return Response.json({ error: 'GitHub connection not found' }, { status: 404 });

        const tool = findToolByName(conn.tools || [], [
          ['create', 'repository'],
          ['create', 'repo'],
          ['create_repo'],
        ]);
        if (!tool) return Response.json({ error: 'GitHub MCP server does not expose a repository creation tool. Available tools: ' + (conn.tools || []).map(t => t.name).join(', ') }, { status: 400 });

        const args: any = { name: repo_name, description: description || '', private: true };
        if (tool.inputSchema?.properties?.auto_init) args.auto_init = true;

        let result;
        try {
          result = await callMcpTool(base44, conn, tool.name, args);
        } catch (e) {
          return Response.json({ error: `Failed to create repository: ${e.message}` }, { status: 502 });
        }

        // Extract owner and URLs from the result
        const owner = result?.owner?.login || result?.full_name?.split('/')[0] || '';
        const repoUrl = result?.html_url || '';
        const repoFullName = result?.full_name || '';

        const repoId = result?.id || '';
        return Response.json({
          success: true,
          owner,
          repo_url: repoUrl,
          repo_full_name: repoFullName,
          repo_id: repoId,
          tool_name: tool.name,
        });
      }

      // ─── Generate file contents with AI and push to GitHub ───
      case 'generate_and_push': {
        const { project_id, files_to_generate, github_connection_id, repo_name, branch, owner } = body;
        if (!files_to_generate || !Array.isArray(files_to_generate) || files_to_generate.length === 0) {
          return Response.json({ error: 'files_to_generate is required' }, { status: 400 });
        }

        const projPage = await base44.entities.CodeProject.filter({ id: project_id }, { limit: 1 });
        const project = projPage.items?.[0];
        if (!project) return Response.json({ error: 'Project not found' }, { status: 404 });

        const connPage = await base44.entities.ConnectorConnection.filter(
          { id: github_connection_id, user_id: user.id, status: 'connected' },
          { limit: 1 }
        );
        const conn = connPage.items?.[0];
        if (!conn) return Response.json({ error: 'GitHub connection not found' }, { status: 404 });

        const fileTool = findToolByName(conn.tools || [], [
          ['create_or_update_file'],
          ['push', 'file'],
          ['create', 'file'],
          ['update', 'file'],
          ['write', 'file'],
        ]);
        if (!fileTool) return Response.json({ error: 'GitHub MCP server does not expose a file creation tool' }, { status: 400 });

        // Generate file contents using InvokeLLM
        const fileList = files_to_generate.map(f => `- ${f.path}: ${f.purpose}`).join('\n');
        const genPrompt = `You are an expert developer. Generate the COMPLETE content for the following files for a ${project.framework} application.

Application: ${project.title}
Description: ${project.description || 'A web application'}

Files to generate:
${fileList}

Return a JSON object with:
- files: Array of {path, content} with the COMPLETE file content for each file

Rules:
- Every file must be complete and functional, NEVER a stub or placeholder
- Use modern, clean code following the framework's conventions
- Include proper imports and exports
- All UI must be styled with Tailwind CSS classes
- Ensure the app works when built with "${project.build_command}" and output to "${project.output_dir}"
- Write real, production-quality code
- For package.json, include all needed dependencies with correct versions
- For config files, use standard configurations
- For React components, use functional components with hooks
- Make the application visually polished with good spacing, colors, and typography`;

        const res = await base44.integrations.Core.InvokeLLM({
          prompt: genPrompt,
          response_json_schema: {
            type: "object",
            properties: {
              files: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    path: { type: "string" },
                    content: { type: "string" }
                  }
                }
              }
            }
          }
        });

        const generatedFiles = res.files || [];

        // Push each file to GitHub
        const pushedFiles = [];
        for (const file of generatedFiles) {
          try {
            const args: any = {
              owner: owner || '',
              repo: repo_name,
              path: file.path,
              content: file.content,
              message: `Add ${file.path}`,
              branch: branch || 'main',
            };
            await callMcpTool(base44, conn, fileTool.name, args);
            pushedFiles.push({ path: file.path, status: 'pushed' });
          } catch (e) {
            pushedFiles.push({ path: file.path, status: 'error', error: e.message });
          }
        }

        return Response.json({ success: true, files: pushedFiles });
      }

      // ─── Deploy to Netlify or AWS Amplify ───
      case 'deploy': {
        const { hosting_provider, repo_name, branch, build_command, output_dir, owner, repo_full_name, repo_id } = body;
        const provider = hosting_provider || 'netlify';

        if (provider === 'netlify') {
          const netlifyConn = await findConnection(base44, user.id, 'netlify');
          if (!netlifyConn) return Response.json({ error: 'Netlify connection not found. Connect Netlify in the Connectors page first.' }, { status: 404 });

          const cred = await getCredentials(base44, netlifyConn.id);
          if (!cred) return Response.json({ error: 'Netlify credentials not found' }, { status: 404 });
          const netlifyToken = cred.access_token || (cred.auth_header || '').replace(/^Bearer\s+/, '');

          // Create a Netlify site linked to the GitHub repo via Netlify REST API
          // (the MCP server only exposes read tools, so we call the API directly)
          const fullRepo = repo_full_name || (owner ? `${owner}/${repo_name}` : repo_name);
          const siteBody: any = {
            name: repo_name,
            repo: {
              provider: 'github',
              repo: fullRepo,
              branch: branch || 'main',
              cmd: build_command,
              dir: output_dir,
              private: true,
            },
          };
          if (repo_id) siteBody.repo.repo_id = Number(repo_id);

          let siteData;
          try {
            const siteRes = await fetch('https://api.netlify.com/api/v1/sites', {
              method: 'POST',
              headers: {
                'Authorization': `Bearer ${netlifyToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(siteBody),
              signal: AbortSignal.timeout(30000),
            });
            siteData = await siteRes.json();
            if (!siteRes.ok) {
              const errMsg = siteData.message || siteData.error || `HTTP ${siteRes.status}`;
              if (/not.*access|git_repo_not_found|repo.*not.*found|forbidden/i.test(errMsg) || siteData.code === 'git_repo_not_found') {
                return Response.json({
                  error: `Netlify could not access the GitHub repository "${fullRepo}". Install the Netlify GitHub App and grant access to this repo, then try again. (${errMsg})`,
                }, { status: 400 });
              }
              return Response.json({ error: `Failed to create Netlify site: ${errMsg}` }, { status: 502 });
            }
          } catch (e) {
            return Response.json({ error: `Failed to reach Netlify API: ${e.message}` }, { status: 502 });
          }

          const siteId = siteData.id || '';
          const siteUrl = siteData.ssl_url || siteData.url || '';

          return Response.json({
            success: true,
            site_id: siteId,
            site_url: siteUrl,
            deploy_id: '',
            provider: 'netlify',
            connection_id: netlifyConn.id,
          });
        }

        // AWS Amplify Hosting
        if (provider === 'aws_amplify' || provider === 'aws') {
          const awsConn = await findConnection(base44, user.id, 'aws');
          if (!awsConn) return Response.json({ error: 'AWS connection not found. Connect AWS in the Connectors page first.' }, { status: 404 });

          const createAppTool = findToolByName(awsConn.tools || [], [
            ['create', 'app'],
            ['create', 'amplify'],
            ['create_amplify_app'],
          ]);
          if (!createAppTool) return Response.json({ error: 'AWS MCP server does not expose an Amplify app creation tool. Available: ' + (awsConn.tools || []).map(t => t.name).join(', ') }, { status: 400 });

          let appResult;
          try {
            const repoUrl = owner ? `https://github.com/${owner}/${repo_name}` : '';
            const appArgs: any = { name: repo_name };
            if (createAppTool.inputSchema?.properties?.repository !== undefined) appArgs.repository = repoUrl;
            if (createAppTool.inputSchema?.properties?.platform !== undefined) appArgs.platform = 'WEB';
            appResult = await callMcpTool(base44, awsConn, createAppTool.name, appArgs);
          } catch (e) {
            return Response.json({ error: `Failed to create Amplify app: ${e.message}` }, { status: 502 });
          }

          const appId = appResult?.app?.appId || appResult?.appId || appResult?.app?.id || '';
          const appUrl = appResult?.app?.defaultDomain || appResult?.defaultDomain || '';

          return Response.json({
            success: true,
            site_id: appId,
            site_url: appUrl ? `https://${appUrl}` : '',
            provider: 'aws_amplify',
            connection_id: awsConn.id,
          });
        }

        return Response.json({ error: 'Unknown hosting provider' }, { status: 400 });
      }

      // ─── Check deployment status ───
      case 'deploy_status': {
        const { site_id, connection_id } = body;

        const connPage = await base44.entities.ConnectorConnection.filter(
          { id: connection_id, user_id: user.id, status: 'connected' },
          { limit: 1 }
        );
        const conn = connPage.items?.[0];
        if (!conn) return Response.json({ error: 'Connection not found' }, { status: 404 });

        const cred = await getCredentials(base44, conn.id);
        if (!cred) return Response.json({ error: 'Credentials not found' }, { status: 404 });
        const netlifyToken = cred.access_token || (cred.auth_header || '').replace(/^Bearer\s+/, '');

        try {
          const deploysRes = await fetch(`https://api.netlify.com/api/v1/sites/${site_id}/deploys`, {
            headers: { 'Authorization': `Bearer ${netlifyToken}` },
            signal: AbortSignal.timeout(15000),
          });
          if (!deploysRes.ok) {
            return Response.json({ error: `Failed to check deploy status: HTTP ${deploysRes.status}` }, { status: 502 });
          }
          const deploys = await deploysRes.json();
          const latest = Array.isArray(deploys) && deploys.length > 0 ? deploys[0] : null;

          let status = 'building';
          let url = '';

          if (latest) {
            const state = (latest.state || latest.status || '').toLowerCase();
            if (['ready', 'uploaded', 'succeeded', 'live', 'deployed'].includes(state)) {
              status = 'published';
            } else if (['building', 'processing', 'uploading', 'queued', 'pending', 'creating', 'initializing'].includes(state)) {
              status = 'building';
            } else if (['error', 'failed', 'rejected'].includes(state)) {
              status = 'failed';
            }
            url = latest.ssl_url || latest.url || '';
          }

          return Response.json({ status, url });
        } catch (e) {
          return Response.json({ error: e.message }, { status: 502 });
        }
      }

      // ─── List user's projects ───
      case 'list_projects': {
        const page = await base44.entities.CodeProject.filter(
          {},
          { sort: '-updated_date', limit: 50, fields: ['title', 'status', 'repo_name', 'deployment_url', 'framework', 'hosting_provider', 'updated_date'] }
        );
        return Response.json({ projects: page.items || [] });
      }

      // ─── Chat: plan changes for an existing project ───
      case 'chat': {
        const { project_id, message } = body;
        if (!message) return Response.json({ error: 'No message provided' }, { status: 400 });

        const projPage = await base44.entities.CodeProject.filter({ id: project_id }, { limit: 1 });
        const project = projPage.items?.[0];
        if (!project) return Response.json({ error: 'Project not found' }, { status: 404 });

        const existingFiles = (project.files || []).map(f => f.path);

        const planPrompt = `You are an expert developer working on an existing project.

PROJECT: ${project.title}
Framework: ${project.framework}
Repository: ${project.repo_name}
Current deployment URL: ${project.deployment_url || 'not deployed yet'}
Existing files: ${existingFiles.join(', ')}

USER REQUEST: "${message}"

Determine what files need to be created or modified to accomplish this request.
Return ONLY files that need to be created or changed — do not include unchanged files.

Return a JSON object with:
- summary: Brief explanation of what you'll do
- files: Array of {path, purpose} for files to create or modify`;

        const res = await base44.integrations.Core.InvokeLLM({
          prompt: planPrompt,
          response_json_schema: {
            type: "object",
            properties: {
              summary: { type: "string" },
              files: {
                type: "array",
                items: {
                  type: "object",
                  properties: {
                    path: { type: "string" },
                    purpose: { type: "string" }
                  }
                }
              }
            }
          }
        });

        return Response.json({ plan: res });
      }

      default:
        return Response.json({ error: `Unknown action: ${action}` }, { status: 400 });
    }
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}