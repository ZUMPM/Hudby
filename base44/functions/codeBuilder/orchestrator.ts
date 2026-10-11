// Orchestrator — the permanent workflow engine for the Code builder.
// Manages task state, execution order, retries, blockers, and completion.
// Each function is one step in the lifecycle: Understand → Inspect → Plan → Implement → Review → Commit → Deploy → Verify.
import { getFileTree, selectFilesForInspection, readFile, readFiles, buildFileIndex, fileIndexChanged, getHeadSha } from './repoIntelligence.ts';
import { commitFiles, readRepoFiles, getCommitDiff } from './github.ts';
import { inspectPrompt, taskPlanPrompt, implementFilePrompt, reviewPrompt, repairPrompt, ARCHITECTURE_SCHEMA, TASK_PLAN_SCHEMA, GEN_SCHEMA, REVIEW_SCHEMA } from './prompts.ts';
import { callDeepSeek } from '../../shared/deepseek.ts';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── Step 1: Inspect the repository and build an architecture map ───
// Reads the file tree, selects key files, sends to DeepSeek for architecture analysis.
// Stores the result in the project's `architecture` field. Skips if already inspected at this commit.
export async function inspectRepo(base44: any, project: any, ghToken: string) {
  if (!project.repo_full_name) return { skipped: true, reason: 'no repo yet' };

  const branch = project.branch || 'main';
  const sha = await getHeadSha(ghToken, project.repo_full_name, branch);

  // Skip if already inspected at this commit and file index hasn't changed
  if (project.last_inspected_commit === sha && project.architecture?.framework) {
    return { skipped: true, architecture: project.architecture };
  }

  const tree = await getFileTree(ghToken, project.repo_full_name, branch);
  if (!tree.length) return { skipped: true, reason: 'empty repo' };

  const fileIdx = buildFileIndex(tree);
  const needsReinspect = fileIndexChanged(fileIdx, project.file_index || []);

  if (!needsReinspect && project.last_inspected_commit === sha && project.architecture?.framework) {
    return { skipped: true, architecture: project.architecture };
  }

  const pathsToRead = selectFilesForInspection(tree);
  const fileContents = await readFiles(ghToken, project.repo_full_name, branch, pathsToRead);

  const arch = await callDeepSeek(inspectPrompt(fileIdx, fileContents), ARCHITECTURE_SCHEMA, 'deepseek-v4-pro');

  await base44.entities.CodeProject.update(project.id, {
    architecture: arch,
    file_index: fileIdx,
    last_inspected_commit: sha,
  });

  return { architecture: arch, fileCount: tree.length, inspectedFiles: fileContents.length };
}

// ─── Step 2: Plan a task ───
// Creates a CodeTask record and uses DeepSeek to produce a structured implementation plan.
export async function planTask(base44: any, project: any, message: string) {
  const history = (project.messages || [])
    .filter((m: any) => m.role !== 'progress')
    .slice(-10)
    .map((m: any) => `${String(m.role).toUpperCase()}: ${String(m.text || '').slice(0, 400)}`)
    .join('\n');

  const plan = await callDeepSeek(taskPlanPrompt(project, project.architecture, message, history), TASK_PLAN_SCHEMA);

  // Normalize steps — DeepSeek sometimes returns strings instead of {description, files} objects.
  const rawSteps = plan.steps || [];
  const steps = rawSteps.map((s: any, i: number) => {
    if (typeof s === 'string') return { description: s, files: [] };
    if (!s || typeof s !== 'object') return { description: String(s || ''), files: [] };
    return { description: String(s.description || ''), files: Array.isArray(s.files) ? s.files.map(String) : [] };
  });

  // Normalize impacted_files — DeepSeek sometimes returns strings like "create index.html" instead of objects.
  const rawFiles = (plan.impacted_files || []).map((f: any) => {
    if (typeof f === 'string') {
      const m = f.match(/^\s*(create|modify|delete)\s+(.+)$/i);
      if (m) return { path: m[2].trim(), action: m[1].toLowerCase(), summary: '' };
      return { path: f.trim(), action: 'modify', summary: '' };
    }
    return { path: String(f?.path || '').trim(), action: String(f?.action || 'modify').toLowerCase(), summary: String(f?.summary || '') };
  }).filter((f: any) => f.path);

  const task = await base44.asServiceRole.entities.CodeTask.create({
    project_id: project.id,
    user_id: (await base44.auth.me()).id,
    request: message,
    type: plan.task_type || 'build',
    plan: {
      summary: plan.summary,
      acceptance_criteria: plan.acceptance_criteria || [],
      steps,
      impacted_files: rawFiles,
      risks: plan.risks || [],
    },
    changes: rawFiles.map((f: any) => ({ path: f.path, action: f.action, status: 'pending', summary: f.summary })),
    permission_request: plan.needs_permission ? { ...plan.permission_request, status: 'pending' } : null,
    status: plan.needs_permission ? 'awaiting_permission' : 'planning',
  });

  await base44.entities.CodeProject.update(project.id, { current_task_id: task.id });

  return { task, plan };
}

// ─── Step 3: Implement ONE file of the task ───
// The pipeline calls this once per impacted file, so each request stays well inside the time limit and
// every finished file is committed right away — an interrupted build resumes from the next unwritten file.
export async function implementFile(base44: any, task: any, project: any, ghToken: string, path: string) {
  if (!project.repo_full_name) throw new Error('The GitHub repository has not been created yet.');

  const branch = project.branch || 'main';
  const targets = (task.plan?.impacted_files || []).filter((f: any) => f.action !== 'delete');
  const target = targets.find((t: any) => t.path === path);
  if (!target) throw new Error(`${path} is not part of this task's plan.`);

  await updateTask(base44, task.id, { status: 'implementing' });

  // The file's current version plus the files already written in this task, for consistency.
  const writtenPaths = (task.changes || [])
    .filter((c: any) => c.status === 'pushed' && c.path !== path)
    .map((c: any) => c.path);
  const [current, written] = await Promise.all([
    readFile(ghToken, project.repo_full_name, branch, path),
    readFiles(ghToken, project.repo_full_name, branch, writtenPaths.slice(0, 12)),
  ]);

  const allPaths = [...new Set([
    ...(project.file_index || []).map((f: any) => f.path),
    ...(project.files || []).map((f: any) => f.path),
    ...targets.map((t: any) => t.path),
  ])];

  const raw = await callDeepSeek(implementFilePrompt({
    project,
    architecture: project.architecture,
    target,
    plan: task.plan,
    allPaths,
    current,
    written,
    instruction: task.request,
  }), undefined, 'deepseek-v4-pro');
  const content = stripFences(String(raw || ''));
  if (!content.trim()) throw new Error(`The AI returned an empty ${path}.`);

  const sha = await commitFiles(ghToken, project.repo_full_name, branch, [{ path, content }], `${current === null ? 'Add' : 'Update'} ${path}`);

  const changes = (task.changes || []).some((c: any) => c.path === path)
    ? task.changes.map((c: any) => (c.path === path ? { ...c, status: 'pushed' } : c))
    : [...(task.changes || []), { path, action: target.action, status: 'pushed', summary: target.summary || '' }];
  const remaining = targets.filter((t: any) => !changes.some((c: any) => c.path === t.path && c.status === 'pushed')).length;

  const merged = new Map((project.files || []).map((f: any) => [f.path, f]));
  merged.set(path, { path, status: 'pushed' });
  await base44.entities.CodeProject.update(project.id, {
    files: [...merged.values()],
    last_commit_sha: sha,
    status: 'generating',
  });

  await updateTask(base44, task.id, { changes, commit_sha: sha, status: remaining ? 'implementing' : 'reviewing' });

  return { path, commit_sha: sha, remaining };
}

// The model sometimes wraps a file in ```lang fences despite instructions.
function stripFences(text: string) {
  const m = text.trim().match(/^```[\w.+-]*\s*\n([\s\S]*?)\n?```$/);
  return m ? m[1] : text;
}

// ─── Step 4: Review the changes ───
// Reads every file this task wrote (each was its own commit) and uses DeepSeek to check for issues.
export async function reviewTask(base44: any, task: any, project: any, ghToken: string) {
  const paths = (task.changes || []).filter((c: any) => c.status === 'pushed').map((c: any) => c.path);
  if (!paths.length) return { verdict: 'approve', issues: [], summary: 'No changes to review.' };

  await updateTask(base44, task.id, { status: 'reviewing' });

  const changedFiles = await readFiles(ghToken, project.repo_full_name, project.branch || 'main', paths.slice(0, 12));

  if (!changedFiles.length) {
    await updateTask(base44, task.id, { review: { verdict: 'approve', issues: [], summary: 'No reviewable changes.' } });
    return { verdict: 'approve', issues: [], summary: 'No reviewable changes.' };
  }

  const review = await callDeepSeek(reviewPrompt(project, changedFiles, project.architecture), REVIEW_SCHEMA);

  await updateTask(base44, task.id, {
    review,
    status: review.verdict === 'needs_repair' ? 'repairing' : 'completed',
    repair_attempts: review.verdict === 'needs_repair' ? (task.repair_attempts || 0) + 1 : 0,
  });

  return review;
}

// ─── Step 5: Repair critical issues ───
// When the review finds critical issues, re-read the affected files, generate fixes, commit, and re-review.
// Called by the pipeline up to MAX_REPAIRS times.
const MAX_REPAIRS = 2;

export async function repairTask(base44: any, task: any, project: any, ghToken: string) {
  if (!task.commit_sha) throw new Error('No commit to repair.');
  const attempts = (task.repair_attempts || 0);
  if (attempts >= MAX_REPAIRS) {
    return { skipped: true, reason: 'max repairs reached', review: task.review };
  }

  await updateTask(base44, task.id, { status: 'repairing', repair_attempts: attempts + 1 });

  const branch = project.branch || 'main';
  const criticalIssues = (task.review?.issues || []).filter((i: any) => i.severity === 'critical');
  const issuePaths = [...new Set(criticalIssues.map((i: any) => i.file).filter(Boolean))];

  // Read the current state of the files that have issues
  const allFiles = await readRepoFiles(ghToken, project.repo_full_name, branch);
  // Only the files the review flagged, a couple at a time, so the fix fits in one AI response.
  const affected = allFiles.filter((f: any) => issuePaths.includes(f.path)).slice(0, 2);

  if (!affected.length) {
    await updateTask(base44, task.id, { status: 'completed' });
    return { skipped: true, reason: 'no files to repair', review: task.review };
  }

  const res = await callDeepSeek(repairPrompt(project, criticalIssues, affected, project.architecture), GEN_SCHEMA, 'deepseek-v4-pro');

  const generated = (res.files || [])
    .map((f: any) => ({ path: String(f?.path || '').trim(), content: String(f?.content ?? '') }))
    .filter((f: any) => f.path && f.content.trim());

  if (!generated.length) {
    await updateTask(base44, task.id, { status: 'completed' });
    return { skipped: true, reason: 'no fixes generated', review: task.review };
  }

  const message = `Repair: fix ${criticalIssues.length} critical issue(s) from review`;
  const sha = await commitFiles(ghToken, project.repo_full_name, branch, generated, message);

  // Merge repaired files into project files
  const merged = new Map((project.files || []).map((f: any) => [f.path, f]));
  generated.forEach((f: any) => merged.set(f.path, { path: f.path, status: 'pushed' }));

  await base44.entities.CodeProject.update(project.id, {
    files: [...merged.values()],
    last_commit_sha: sha,
  });

  // Re-review the new commit
  const diffFiles = await getCommitDiff(ghToken, project.repo_full_name, sha);
  const changedFiles = (diffFiles || [])
    .filter((f: any) => f.status !== 'removed')
    .map((f: any) => ({ path: f.filename, content: f.patch || '' }));

  let review: any;
  if (changedFiles.length) {
    review = await callDeepSeek(reviewPrompt(project, changedFiles, project.architecture), REVIEW_SCHEMA);
  } else {
    review = { verdict: 'approve', issues: [], summary: 'No reviewable changes.' };
  }

  await updateTask(base44, task.id, {
    commit_sha: sha,
    review,
    status: review.verdict === 'needs_repair' ? 'repairing' : 'completed',
  });

  return { review, commit_sha: sha, repaired: generated.length };
}

// ─── Permission broker ───
// Checks the connector's permission mode before a restricted action.
export function checkPermission(connection: any, action: string): 'allow' | 'ask' | 'deny' {
  if (!connection) return 'deny';
  const mode = connection.permission_mode || 'ask';
  if (mode === 'approve_all') return 'allow';
  if (mode === 'deny_all') return 'deny';
  // Check tool overrides
  const overrides = connection.tool_overrides || {};
  if (overrides[action] === 'allow') return 'allow';
  if (overrides[action] === 'deny') return 'deny';
  return 'ask';
}

// ─── Helper: update a task ───
async function updateTask(base44: any, taskId: string, data: any) {
  await base44.asServiceRole.entities.CodeTask.update(taskId, data);
}