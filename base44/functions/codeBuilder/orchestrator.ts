// Code builder steps: plan a task, then write and commit one file per request.
import { getFileTree, readFile, readFiles } from './repoIntelligence.ts';
import { commitFiles } from './github.ts';
import { taskPlanPrompt, implementFilePrompt } from './prompts.ts';
import { callDeepSeek } from '../../shared/deepseek.ts';
import { deepSeekWithTools, parseJsonContent, buildConnectorContext } from '../../shared/deepseekTools.ts';
import type { TokenUsage } from '../../shared/billing.ts';

const SKIP_PATHS = /^(node_modules|dist|build|\.next|\.git)\//;
const ACTIONS = ['create', 'modify', 'delete'];

// The model sometimes returns strings like "create index.html" instead of objects.
function normalizeFiles(list: any[]) {
  return (list || []).map((f: any) => {
    if (typeof f === 'string') {
      const m = f.match(/^\s*(create|modify|delete)\s+(.+)$/i);
      return m ? { path: m[2].trim(), action: m[1].toLowerCase(), summary: '' } : { path: f.trim(), action: 'modify', summary: '' };
    }
    const action = String(f?.action || '').toLowerCase();
    return {
      path: String(f?.path || '').trim().replace(/^(\.\/|\/)+/, ''),
      action: ACTIONS.includes(action) ? action : 'modify',
      summary: String(f?.summary || f?.purpose || ''),
    };
  }).filter((f: any) => f.path && !f.path.includes('..'));
}

// New projects reuse the file list from the first plan (no second AI call).
// Existing projects get one short planning call with the repo's file list.
export async function planTask(base44: any, project: any, userId: string, message: string, opts: { planFiles?: any[] | null; ghToken?: string | null; activeConnectors?: string[] | null; model?: string }) {
  let plan: any;
  let usage: TokenUsage = { cache_miss_tokens: 0, cache_hit_tokens: 0, completion_tokens: 0 };
  if (opts.planFiles?.length) {
    plan = {
      task_type: 'build',
      summary: project.plan?.summary || '',
      impacted_files: normalizeFiles(opts.planFiles.map((f: any) => ({ ...f, action: 'create' }))),
    };
  } else {
    const tree = opts.ghToken && project.repo_full_name ? await getFileTree(opts.ghToken, project.repo_full_name, project.branch || 'main') : [];
    const paths = tree.map((f) => f.path).filter((p) => !SKIP_PATHS.test(p)).slice(0, 200);
    const history = (project.messages || [])
      .filter((m: any) => m.role === 'user' || m.role === 'assistant')
      .slice(-6)
      .map((m: any) => `${m.role}: ${String(m.text || '').slice(0, 300)}`)
      .join('\n');
    if (opts.activeConnectors?.length) {
      const { dsTools, toolMap, context } = await buildConnectorContext(base44, userId, opts.activeConnectors);
      const r = await deepSeekWithTools(base44, userId, [{ role: 'user', content: taskPlanPrompt(project, paths, message, history, context) }], { tools: { dsTools, toolMap }, json: true, model: opts.model });
      plan = parseJsonContent(r.content);
      usage = r.usage;
    } else {
      const r = await callDeepSeek(taskPlanPrompt(project, paths, message, history), { json: true, model: opts.model });
      plan = r.result;
      usage = r.usage;
    }
    plan.impacted_files = normalizeFiles(plan.impacted_files).slice(0, 8);
  }
  if (!plan.impacted_files.length) return { task: null, plan, usage };

  const task = await base44.asServiceRole.entities.CodeTask.create({
    project_id: project.id,
    user_id: userId,
    request: message,
    type: ['build', 'modify', 'fix', 'feature'].includes(plan.task_type) ? plan.task_type : 'modify',
    plan: { summary: plan.summary || '', impacted_files: plan.impacted_files },
    changes: plan.impacted_files.map((f: any) => ({ path: f.path, action: f.action, status: 'pending', summary: f.summary })),
    status: 'planning',
  });
  await base44.entities.CodeProject.update(project.id, { current_task_id: task.id });
  return { task, plan, usage };
}

// Writes ONE file and commits it with [skip netlify], so Netlify ignores it.
// The publish step afterwards makes the single commit that Netlify deploys.
export async function implementFile(base44: any, task: any, project: any, ghToken: string, path: string, model?: string, activeConnectors?: string[] | null) {
  if (!project.repo_full_name) throw new Error('The GitHub repository has not been created yet.');
  const branch = project.branch || 'main';
  const targets = (task.plan?.impacted_files || []).filter((f: any) => f.action !== 'delete');
  const target = targets.find((t: any) => t.path === path);
  if (!target) throw new Error(`${path} is not part of this task's plan.`);

  const writtenPaths = (task.changes || []).filter((c: any) => c.status === 'pushed' && c.path !== path).map((c: any) => c.path);
  const [current, written] = await Promise.all([
    readFile(ghToken, project.repo_full_name, branch, path),
    readFiles(ghToken, project.repo_full_name, branch, writtenPaths.slice(0, 8)),
  ]);
  const allPaths = [...new Set([...(project.files || []).map((f: any) => f.path), ...targets.map((t: any) => t.path)])];

  let raw; let usage;
  if (activeConnectors?.length) {
    const { dsTools, toolMap, context: connCtx } = await buildConnectorContext(base44, task.user_id, activeConnectors);
    const res = await deepSeekWithTools(base44, task.user_id, [{ role: 'user', content: implementFilePrompt({ project, target, targets, allPaths, current, written, instruction: task.request, connectorContext: connCtx }) }], { tools: { dsTools, toolMap }, model, maxTokens: 16384 });
    raw = res.content;
    usage = res.usage;
  } else {
    const res = await callDeepSeek(
      implementFilePrompt({ project, target, targets, allPaths, current, written, instruction: task.request }),
      { model, maxTokens: 16384 },
    );
    raw = res.result;
    usage = res.usage;
  }
  const content = stripFences(String(raw || ''));
  if (!content.trim()) throw new Error(`The AI returned an empty ${path}.`);

  const sha = await commitFiles(ghToken, project.repo_full_name, branch, [{ path, content }], `${current === null ? 'Add' : 'Update'} ${path} [skip netlify]`);

  const changes = (task.changes || []).some((c: any) => c.path === path)
    ? task.changes.map((c: any) => (c.path === path ? { ...c, status: 'pushed' } : c))
    : [...(task.changes || []), { path, action: target.action, status: 'pushed', summary: target.summary || '' }];
  const remaining = targets.filter((t: any) => !changes.some((c: any) => c.path === t.path && c.status === 'pushed')).length;

  const merged = new Map((project.files || []).map((f: any) => [f.path, f]));
  merged.set(path, { path, status: 'pushed' });
  await base44.entities.CodeProject.update(project.id, { files: [...merged.values()], last_commit_sha: sha, status: 'generating' });
  await base44.asServiceRole.entities.CodeTask.update(task.id, { changes, status: remaining ? 'implementing' : 'pushing' });

  return { path, remaining, usage };
}

function stripFences(text: string) {
  const m = text.trim().match(/^```[\w.+-]*\s*\n([\s\S]*?)\n?```$/);
  return m ? m[1] : text;
}