import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { refreshAccessToken } from '../../shared/mcpClient.ts';
import { createRepo, ensureInitialized, commitFiles, readRepoFiles, getRepo, addDeployKey, addWebhook } from './github.ts';
import { checkNetlifyToken, createSite, getSite, createDeployKey, linkRepo, triggerBuild, listDeploys, getDeploy } from './netlify.ts';
import { PLAN_SCHEMA, ROUTER_SCHEMA, GEN_SCHEMA, planPrompt, routerPrompt, genPrompt, CODE_MODE_SCHEMA, codeModePrompt } from './prompts.ts';
import { inspectRepo, planTask, implementFile, reviewTask, repairTask, checkPermission } from './orchestrator.ts';
import { callDeepSeek } from '../../shared/deepseek.ts';

// Code builder: GitHub repo → AI-written files committed → Netlify project linked to the repo → build → live URL.
// Every step reads/writes the CodeProject record, so a failed run can resume where it stopped.

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
const fail = (error: string, status = 400, code?: string) => Response.json({ error, code }, { status });

function slug(s: string) {
  return String(s || 'echo-site').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'echo-site';
}

function cleanPath(p: string) {
  const s = String(p || '').trim().replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '');
  if (!s || s.includes('..') || s.startsWith('.git/')) return '';
  return s;
}

const cleanFiles = (files: any[]) =>
  (files || []).map((f) => ({ path: cleanPath(f?.path), purpose: String(f?.purpose || '') })).filter((f) => f.path);

// ─── Tokens (stored privately, never sent to the browser) ───

async function tokenFor(base44, conn: any) {
  const page = await base44.asServiceRole.entities.ConnectorCredentials.filter({ connection_id: conn.id }, { limit: 1 });
  let cred = page.items?.[0];
  if (!cred) return null;
  if (cred.token_expires_at && cred.refresh_token && new Date(cred.token_expires_at).getTime() - Date.now() < 5 * 60 * 1000) {
    try {
      const r = await refreshAccessToken(cred.auth_metadata, cred.refresh_token, cred.client_id, cred.client_secret);
      await base44.asServiceRole.entities.ConnectorCredentials.update(cred.id, {
        access_token: r.access_token,
        refresh_token: r.refresh_token || cred.refresh_token,
        token_expires_at: r.expires_in ? new Date(Date.now() + r.expires_in * 1000).toISOString() : null,
      });
      cred = { ...cred, access_token: r.access_token };
    } catch (e) {
      console.warn('[codeBuilder] token refresh failed:', e.message);
    }
  }
  return cred.access_token || String(cred.auth_header || '').replace(/^Bearer\s+/i, '') || null;
}

async function userConnections(base44, userId: string, providerId: string) {
  const page = await base44.entities.ConnectorConnection.filter(
    { user_id: userId, provider_id: providerId, status: 'connected' },
    { sort: '-created_date', limit: 10 }
  );
  return page.items || [];
}

async function githubAuth(base44, userId: string) {
  const [conn] = await userConnections(base44, userId, 'github');
  return conn ? { conn, token: await tokenFor(base44, conn) } : { conn: null, token: null };
}

// Only a token that works with Netlify's REST API can create and link projects.
async function netlifyAuth(base44, userId: string) {
  for (const conn of await userConnections(base44, userId, 'netlify')) {
    const token = await tokenFor(base44, conn);
    if (token && await checkNetlifyToken(token)) return { conn, token };
  }
  return { conn: null, token: null };
}

const NETLIFY_RECONNECT = 'Netlify needs to be reconnected so Echo AI can create and link projects in your account.';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return fail('Unauthorized', 401);

    const body = await req.json();
    const { action } = body;

    const loadProject = async () => {
      if (!body.project_id) return null;
      const page = await base44.entities.CodeProject.filter({ id: body.project_id }, { limit: 1 });
      return page.items?.[0] || null;
    };
    const updateProject = (id: string, data: any) => base44.entities.CodeProject.update(id, data);

    switch (action) {

      case 'get_state': {
        const page = await base44.entities.ConnectorConnection.filter({ user_id: user.id, status: 'connected' }, { sort: '-created_date', limit: 50 });
        const conns = page.items || [];
        const summarize = (c: any) => c ? { id: c.id, name: c.provider_name, tools: (c.tools || []).map((t: any) => t.name) } : null;
        const github = conns.find((c) => c.provider_id === 'github');
        const hasNetlify = conns.some((c) => c.provider_id === 'netlify');
        const netlify = hasNetlify ? (await netlifyAuth(base44, user.id)).conn : null;
        return Response.json({
          connections: {
            github: summarize(github),
            netlify: summarize(netlify),
            aws: summarize(conns.find((c) => c.provider_id === 'aws')),
          },
          netlify_reconnect: hasNetlify && !netlify,
        });
      }

      case 'plan': {
        if (!body.prompt) return fail('Type a message first');
        const plan = await callDeepSeek(planPrompt(body.prompt), PLAN_SCHEMA);
        if (plan.is_build_request) {
          plan.files = cleanFiles(plan.files).slice(0, 8);
          plan.repo_name = slug(plan.repo_name || plan.project_name);
        }
        return Response.json({ plan });
      }

      case 'chat': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        const message = body.prompt || body.message;
        if (!message) return fail('Type a message first');
        const res = await callDeepSeek(routerPrompt(project, message), ROUTER_SCHEMA);
        const routed = ['update_code', 'retry', 'answer'].includes(res.action) ? res.action : 'answer';
        return Response.json({
          action: routed,
          reply: res.reply || (routed === 'retry' ? "Picking up where we left off." : "Got it."),
          files: cleanFiles(res.files).slice(0, 6),
        });
      }

      case 'create_repo': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        if (project.repo_full_name) return Response.json({ repo_full_name: project.repo_full_name, repo_url: project.repo_url });
        const { token } = await githubAuth(base44, user.id);
        if (!token) return fail('Connect GitHub first.', 400, 'github_reconnect');

        const repo = await createRepo(token, slug(project.repo_name || project.title), String(project.description || '').slice(0, 300));
        await ensureInitialized(token, repo.full_name, project.title);
        await updateProject(project.id, {
          status: 'repo_created',
          repo_name: repo.name,
          repo_full_name: repo.full_name,
          repo_url: repo.html_url,
          branch: repo.default_branch || 'main',
          error_message: '',
        });
        return Response.json({ repo_full_name: repo.full_name, repo_url: repo.html_url });
      }

      case 'generate_and_push': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        if (!project.repo_full_name) return fail('The GitHub repository has not been created yet.');
        const targets = cleanFiles(body.files).slice(0, 8);
        if (!targets.length) return fail('No files to write.');
        const { token } = await githubAuth(base44, user.id);
        if (!token) return fail('Connect GitHub first.', 400, 'github_reconnect');

        const branch = project.branch || 'main';
        await updateProject(project.id, { status: 'generating', error_message: '' });
        const existing = await readRepoFiles(token, project.repo_full_name, branch);
        const allPaths = [...new Set([...existing.map((f) => f.path), ...(project.files || []).map((f: any) => f.path), ...targets.map((t) => t.path)])];

        const res = await callDeepSeek(
          genPrompt(project, targets, allPaths, existing, body.instruction || project.description),
          GEN_SCHEMA,
          'deepseek-v4-pro',
        );
        const generated = (res.files || [])
          .map((f: any) => ({ path: cleanPath(f?.path), content: String(f?.content ?? '') }))
          .filter((f: any) => f.path && f.content.trim());
        if (!generated.length) return fail('The AI returned no file contents. Send "try again" and I will retry.', 502);

        const message = generated.length === 1 ? `Update ${generated[0].path}` : `Update ${generated.length} files`;
        const sha = await commitFiles(token, project.repo_full_name, branch, generated, message);

        const merged = new Map((project.files || []).map((f: any) => [f.path, f]));
        generated.forEach((f: any) => merged.set(f.path, { path: f.path, status: 'pushed' }));
        await updateProject(project.id, { files: [...merged.values()], last_commit_sha: sha });

        return Response.json({
          files: generated.map((f: any) => ({ path: f.path, status: 'pushed' })),
          missing: targets.filter((t) => !generated.some((g: any) => g.path === t.path)).map((t) => t.path),
          commit_sha: sha,
        });
      }

      case 'deploy': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        if (!project.repo_full_name) return fail('The GitHub repository has not been created yet.');
        const nfAuth = await netlifyAuth(base44, user.id);
        if (!nfAuth.token) return fail(NETLIFY_RECONNECT, 400, 'netlify_reconnect');
        const { token: ghToken } = await githubAuth(base44, user.id);
        if (!ghToken) return fail('Connect GitHub first.', 400, 'github_reconnect');

        const branch = project.branch || 'main';
        const isStatic = /static/i.test(project.framework || '');
        await updateProject(project.id, { status: 'deploying', deploy_status: 'queued', error_message: '' });

        let siteId = project.site_id;
        let site: any = null;
        let linked = false;

        if (!siteId || !project.netlify_linked) {
          site = siteId ? await getSite(nfAuth.token, siteId) : await createSite(nfAuth.token, project.repo_name || project.title);
          siteId = site.id;
          await updateProject(project.id, {
            site_id: siteId,
            site_name: site.name,
            hosting_connection_id: nfAuth.conn.id,
            deployment_url: site.ssl_url || site.url || '',
          });
          // Same flow as `netlify init` for GitHub: deploy key → link repo → push webhook
          const repo = await getRepo(ghToken, project.repo_full_name);
          const key = await createDeployKey(nfAuth.token);
          await addDeployKey(ghToken, repo.full_name, key.public_key);
          site = await linkRepo(nfAuth.token, siteId, {
            repo,
            deployKeyId: key.id,
            branch,
            cmd: isStatic ? '' : (project.build_command || ''),
            dir: isStatic ? '' : (project.output_dir || ''),
          });
          if (site.deploy_hook) await addWebhook(ghToken, repo.full_name, site.deploy_hook);
          await updateProject(project.id, { netlify_linked: true });
          linked = true;
        }

        // An already-linked site builds from the push webhook — reuse that build when it shows up.
        let deployId = '';
        if (!linked && project.last_commit_sha) {
          // The push webhook already triggers a build on a linked site — wait for it
          // before manually triggering a duplicate (which wastes Netlify build minutes).
          for (let i = 0; i < 8 && !deployId; i++) {
            const deploys = await listDeploys(nfAuth.token, siteId).catch(() => []);
            deployId = (deploys || []).find((d: any) => d.commit_ref === project.last_commit_sha)?.id || '';
            if (!deployId) await sleep(4000);
          }
        }
        if (!deployId) deployId = (await triggerBuild(nfAuth.token, siteId)).deploy_id;

        if (!site) site = await getSite(nfAuth.token, siteId);
        await updateProject(project.id, { deploy_id: deployId, deploy_status: 'building' });
        return Response.json({
          site_id: siteId,
          site_name: site.name,
          site_url: site.ssl_url || site.url || '',
          deploy_id: deployId,
          linked,
        });
      }

      case 'deploy_status': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        const deployId = body.deploy_id || project.deploy_id;
        if (!deployId) return fail('No deploy to check.');
        const { token } = await netlifyAuth(base44, user.id);
        if (!token) return fail(NETLIFY_RECONNECT, 400, 'netlify_reconnect');

        const d = await getDeploy(token, deployId);
        const state = String(d.state || '').toLowerCase();
        if (state === 'ready') {
          const url = d.ssl_url || d.url || project.deployment_url;
          await updateProject(project.id, { status: 'deployed', deploy_status: 'published', deployment_url: url, error_message: '' });
          return Response.json({ status: 'published', url });
        }
        if (state === 'error' || state === 'rejected') {
          const msg = `The Netlify build failed: ${d.error_message || 'no details from Netlify'}`;
          await updateProject(project.id, { status: 'error', deploy_status: 'failed', error_message: msg });
          return Response.json({ status: 'failed', error: msg });
        }
        if (state === 'skipped') {
          const msg = `Netlify skipped the build. This usually means your Netlify account is out of build minutes — check your Netlify billing plan, then click Continue to retry. (Netlify: ${d.error_message || 'account credit usage exceeded'})`;
          await updateProject(project.id, { status: 'error', deploy_status: 'failed', error_message: msg });
          return Response.json({ status: 'failed', error: msg });
        }
        return Response.json({ status: 'building', state });
      }

      // ─── Orchestration actions ───

      case 'inspect': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        if (!project.repo_full_name) return fail('The GitHub repository has not been created yet.');
        const { token } = await githubAuth(base44, user.id);
        if (!token) return fail('Connect GitHub first.', 400, 'github_reconnect');
        const result = await inspectRepo(base44, project, token);
        return Response.json(result);
      }

      case 'start_task': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        if (!body.message) return fail('Type a message first');
        const { task, plan } = await planTask(base44, project, body.message);
        return Response.json({ task_id: task.id, plan, status: task.status });
      }

      case 'get_task': {
        if (!body.task_id) return fail('Task ID required');
        const page = await base44.asServiceRole.entities.CodeTask.filter({ id: body.task_id, user_id: user.id }, { limit: 1 });
        const task = page.items?.[0];
        if (!task) return fail('Task not found', 404);
        return Response.json({ task });
      }

      // Writes and commits ONE file of the task — the pipeline calls this per file.
      case 'implement_file': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        if (!body.task_id || !body.path) return fail('Task ID and file path required');
        const taskPage = await base44.asServiceRole.entities.CodeTask.filter({ id: body.task_id, user_id: user.id }, { limit: 1 });
        const task = taskPage.items?.[0];
        if (!task) return fail('Task not found', 404);
        const { token } = await githubAuth(base44, user.id);
        if (!token) return fail('Connect GitHub first.', 400, 'github_reconnect');

        // Check permission for GitHub write
        const [conn] = await userConnections(base44, user.id, 'github');
        const perm = checkPermission(conn, 'github_write');
        if (perm === 'ask' && !body.permission_granted) {
          await base44.asServiceRole.entities.CodeTask.update(task.id, {
            status: 'awaiting_permission',
            permission_request: { connector: 'GitHub', action: 'Commit and push code', reason: 'Writing changes to your repository requires permission.', scope: 'repo:contents', status: 'pending' },
          });
          return Response.json({ needs_permission: true, permission_request: { connector: 'GitHub', action: 'Commit and push code', reason: 'Writing changes to your repository requires permission.', scope: 'repo:contents' } });
        }

        return Response.json(await implementFile(base44, task, project, token, body.path));
      }

      case 'review_task': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        if (!body.task_id) return fail('Task ID required');
        const taskPage = await base44.asServiceRole.entities.CodeTask.filter({ id: body.task_id }, { limit: 1 });
        const task = taskPage.items?.[0];
        if (!task) return fail('Task not found', 404);
        const { token } = await githubAuth(base44, user.id);
        if (!token) return fail('Connect GitHub first.', 400, 'github_reconnect');
        const review = await reviewTask(base44, task, project, token);
        return Response.json(review);
      }

      case 'repair_task': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        if (!body.task_id) return fail('Task ID required');
        const taskPage = await base44.asServiceRole.entities.CodeTask.filter({ id: body.task_id }, { limit: 1 });
        const task = taskPage.items?.[0];
        if (!task) return fail('Task not found', 404);
        if (!task.review || task.review.verdict !== 'needs_repair') return fail('Task does not need repair');
        const { token } = await githubAuth(base44, user.id);
        if (!token) return fail('Connect GitHub first.', 400, 'github_reconnect');
        const result = await repairTask(base44, task, project, token);
        return Response.json(result);
      }

      case 'resolve_permission': {
        if (!body.task_id) return fail('Task ID required');
        const taskPage = await base44.asServiceRole.entities.CodeTask.filter({ id: body.task_id }, { limit: 1 });
        const task = taskPage.items?.[0];
        if (!task) return fail('Task not found', 404);
        const approved = !!body.approved;
        await base44.asServiceRole.entities.CodeTask.update(task.id, {
          status: approved ? 'planning' : 'error',
          permission_request: { ...(task.permission_request || {}), status: approved ? 'approved' : 'denied' },
          error: approved ? '' : 'Permission denied by user.',
        });
        return Response.json({ approved });
      }

      // ─── Code mode (pure code, no deploy) ───
      case 'code_chat': {
        if (!body.prompt) return fail('Type a message first');
        const files = Array.isArray(body.files) ? body.files : [];
        // Fast model, no hidden thinking, and room for complete multi-file code.
        const res = await callDeepSeek(codeModePrompt(body.prompt, files), CODE_MODE_SCHEMA, 'deepseek-flash', 32768);
        const cleanFiles = (res.files || [])
          .map((f: any) => ({ path: cleanPath(f?.path), content: String(f?.content ?? '') }))
          .filter((f: any) => f.path && f.content.trim());
        return Response.json({ files: cleanFiles, reply: res.reply || 'Done.' });
      }

      case 'list_projects': {
        const page = await base44.entities.CodeProject.filter(
          {},
          { sort: '-updated_date', limit: 50, fields: ['title', 'status', 'repo_name', 'deployment_url', 'framework', 'hosting_provider', 'updated_date'] }
        );
        return Response.json({ projects: page.items || [] });
      }

      default:
        return fail(`Unknown action: ${action}`);
    }
  } catch (error) {
    console.error('[codeBuilder]', error.message);
    return Response.json({ error: error.message, code: error.isRateLimit ? 'github_rate_limit' : error.code }, { status: error.status && error.status < 500 ? 400 : 500 });
  }
}