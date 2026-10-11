import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { refreshAccessToken } from '../../shared/mcpClient.ts';
import { createRepo, ensureInitialized, getRepo, addDeployKey, addWebhook, emptyCommit } from './github.ts';
import { checkNetlifyToken, createSite, getSite, createDeployKey, linkRepo, listDeploys } from './netlify.ts';
import { planPrompt, codeModePrompt, isStaticProject } from './prompts.ts';
import { planTask, implementFile } from './orchestrator.ts';
import { callDeepSeek } from '../../shared/deepseek.ts';

// Code builder: GitHub repo → Netlify project linked to the repo → AI writes files → one publish commit.
// Netlify deploys by itself from that GitHub push; Hudby never starts Netlify builds.

const fail = (error: string, status = 400, code?: string) => Response.json({ error, code }, { status });

function slug(s: string) {
  return String(s || 'echo-site').toLowerCase().replace(/[^a-z0-9-]/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'echo-site';
}

function cleanPath(p: string) {
  const s = String(p || '').trim().replace(/\\/g, '/').replace(/^(\.\/|\/)+/, '');
  if (!s || s.includes('..') || s.startsWith('.git/')) return '';
  return s;
}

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

const NETLIFY_RECONNECT = 'Netlify needs to be reconnected so Hudby can create and link projects in your account.';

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
    const loadTask = async () => {
      if (!body.task_id) return null;
      const page = await base44.asServiceRole.entities.CodeTask.filter({ id: body.task_id, user_id: user.id }, { limit: 1 });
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

      // New project: what to build and which files to write.
      case 'plan': {
        if (!body.prompt) return fail('Type a message first');
        const plan = await callDeepSeek(planPrompt(body.prompt), { json: true });
        if (plan.is_build_request) {
          plan.files = (plan.files || [])
            .map((f: any) => ({ path: cleanPath(f?.path), purpose: String(f?.purpose || '') }))
            .filter((f: any) => f.path)
            .slice(0, 10);
          plan.repo_name = slug(plan.repo_name || plan.project_name);
        }
        return Response.json({ plan });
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

      // Creates the Netlify project and connects it to the GitHub repo (deploy key + push webhook),
      // same as `netlify init`. No build is started — from now on every GitHub push deploys on its own.
      case 'link_netlify': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        if (!project.repo_full_name) return fail('The GitHub repository has not been created yet.');
        if (project.netlify_linked) return Response.json({ site_name: project.site_name, site_url: project.deployment_url });
        const nfAuth = await netlifyAuth(base44, user.id);
        if (!nfAuth.token) return fail(NETLIFY_RECONNECT, 400, 'netlify_reconnect');
        const { token: ghToken } = await githubAuth(base44, user.id);
        if (!ghToken) return fail('Connect GitHub first.', 400, 'github_reconnect');

        const site = project.site_id ? await getSite(nfAuth.token, project.site_id) : await createSite(nfAuth.token, project.repo_name || project.title);
        const siteUrl = site.ssl_url || site.url || '';
        await updateProject(project.id, { site_id: site.id, site_name: site.name, hosting_connection_id: nfAuth.conn.id, deployment_url: siteUrl });

        const isStatic = isStaticProject(project);
        const repo = await getRepo(ghToken, project.repo_full_name);
        const key = await createDeployKey(nfAuth.token);
        await addDeployKey(ghToken, repo.full_name, key.public_key);
        const linked = await linkRepo(nfAuth.token, site.id, {
          repo,
          deployKeyId: key.id,
          branch: project.branch || 'main',
          cmd: isStatic ? '' : (project.build_command || ''),
          dir: isStatic ? '' : (project.output_dir || ''),
        });
        if (linked.deploy_hook) await addWebhook(ghToken, repo.full_name, linked.deploy_hook);
        await updateProject(project.id, { netlify_linked: true });
        return Response.json({ site_name: site.name, site_url: siteUrl });
      }

      case 'start_task': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        if (!body.message) return fail('Type a message first');
        const planFiles = body.use_plan ? project.plan?.files : null;
        const ghToken = planFiles?.length ? null : (await githubAuth(base44, user.id)).token;
        const { task, plan } = await planTask(base44, project, user.id, body.message, { planFiles, ghToken });
        return Response.json({ task_id: task?.id || null, plan });
      }

      case 'get_task': {
        const task = await loadTask();
        if (!task) return fail('Task not found', 404);
        return Response.json({ task });
      }

      // Writes and commits ONE file of the task — the pipeline calls this per file.
      case 'implement_file': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        if (!body.path) return fail('File path required');
        const task = await loadTask();
        if (!task) return fail('Task not found', 404);
        const { token } = await githubAuth(base44, user.id);
        if (!token) return fail('Connect GitHub first.', 400, 'github_reconnect');
        return Response.json(await implementFile(base44, task, project, token, body.path, body.model));
      }

      // One commit without [skip netlify] — this GitHub push is what Netlify deploys.
      case 'publish': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        const task = await loadTask();
        // Already published and still building: keep watching that deploy instead of starting another.
        if (task?.status === 'deploying' && project.deploy_status === 'building' && project.last_commit_sha) {
          return Response.json({ commit_sha: project.last_commit_sha });
        }
        const { token } = await githubAuth(base44, user.id);
        if (!token) return fail('Connect GitHub first.', 400, 'github_reconnect');
        const summary = String(task?.plan?.summary || task?.request || project.title).slice(0, 100);
        const sha = await emptyCommit(token, project.repo_full_name, project.branch || 'main', `Publish: ${summary}`);
        await updateProject(project.id, { status: 'deploying', deploy_status: 'building', last_commit_sha: sha, error_message: '' });
        if (task) await base44.asServiceRole.entities.CodeTask.update(task.id, { status: 'deploying', commit_sha: sha });
        return Response.json({ commit_sha: sha });
      }

      // Read-only: finds the Netlify deploy for the published commit.
      case 'deploy_status': {
        const project = await loadProject();
        if (!project) return fail('Project not found', 404);
        const sha = body.commit_sha || project.last_commit_sha;
        if (!project.site_id || !sha) return fail('Nothing has been published yet.');
        const { token } = await netlifyAuth(base44, user.id);
        if (!token) return fail(NETLIFY_RECONNECT, 400, 'netlify_reconnect');

        const d = ((await listDeploys(token, project.site_id)) || []).find((x: any) => x.commit_ref === sha);
        if (!d) return Response.json({ status: 'waiting' });
        const state = String(d.state || '').toLowerCase();
        if (state === 'ready') {
          const url = d.ssl_url || d.url || project.deployment_url;
          await updateProject(project.id, { status: 'deployed', deploy_status: 'published', deploy_id: d.id, deployment_url: url, error_message: '' });
          if (project.current_task_id) {
            await base44.asServiceRole.entities.CodeTask.update(project.current_task_id, { status: 'completed', deploy_status: 'published', deploy_url: url });
          }
          return Response.json({ status: 'published', url });
        }
        if (['error', 'rejected', 'skipped'].includes(state)) {
          const msg = state === 'skipped'
            ? `Netlify skipped the build, which usually means your Netlify account is out of build minutes. Check your Netlify plan, then click Continue. (Netlify: ${d.error_message || 'no details'})`
            : `The Netlify build failed: ${d.error_message || 'no details from Netlify'}`;
          await updateProject(project.id, { status: 'error', deploy_status: 'failed', deploy_id: d.id, error_message: msg });
          return Response.json({ status: 'failed', error: msg });
        }
        return Response.json({ status: 'building', state });
      }

      // ─── Code mode (pure code, no deploy) ───
      case 'code_chat': {
        if (!body.prompt) return fail('Type a message first');
        const files = Array.isArray(body.files) ? body.files : [];
        const res = await callDeepSeek(codeModePrompt(body.prompt, files), { json: true, model: body.model, maxTokens: 32768 });
        const out = (res.files || [])
          .map((f: any) => ({ path: cleanPath(f?.path), content: String(f?.content ?? '') }))
          .filter((f: any) => f.path && f.content.trim());
        return Response.json({ files: out, reply: res.reply || 'Done.' });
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