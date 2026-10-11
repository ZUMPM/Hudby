// Orchestrator — the permanent workflow engine for the Code builder.
// Manages task state, execution order, retries, blockers, and completion.
// Each function is one step in the lifecycle: Understand → Inspect → Plan → Implement → Review → Commit → Deploy → Verify.
import { getFileTree, selectFilesForInspection, readFiles, buildFileIndex, fileIndexChanged, getHeadSha } from './repoIntelligence.ts';
import { commitFiles, readRepoFiles, getCommitDiff } from './github.ts';
import { inspectPrompt, taskPlanPrompt, implementPrompt, reviewPrompt, repairPrompt, ARCHITECTURE_SCHEMA, TASK_PLAN_SCHEMA, GEN_SCHEMA, REVIEW_SCHEMA } from './prompts.ts';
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

  const arch = await callDeepSeek(inspectPrompt(fileIdx, fileContents), ARCHITECTURE_SCHEMA);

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

  const task = await base44.asServiceRole.entities.CodeTask.create({
    project_id: project.id,
    user_id: (await base44.auth.me()).id,
    request: message,
    type: plan.task_type || 'build',
    status: 'planning',
    plan: {
      summary: plan.summary,
      acceptance_criteria: plan.acceptance_criteria || [],
      steps,
      impacted_files: (plan.impacted_files || []).map((f: any) => ({ path: f.path, action: f.action, summary: f.summary })),
      risks: plan.risks || [],
    },
    changes: (plan.impacted_files || []).map((f: any) => ({ path: f.path, action: f.action, status: 'pending', summary: f.summary })),
    permission_request: plan.needs_permission ? { ...plan.permission_request, status: 'pending' } : null,
    status: plan.needs_permission ? 'awaiting_permission' : 'planning',
  });

  await base44.entities.CodeProject.update(project.id, { current_task_id: task.id });

  return { task, plan };
}

// ─── Step 3: Implement the task ───
// Reads existing files, generates new/modified content via DeepSeek, commits to GitHub.
export async function implementTask(base44: any, task: any, project: any, ghToken: string) {
  if (!project.repo_full_name) throw new Error('The GitHub repository has not been created yet.');

  const branch = project.branch || 'main';
  const targets = (task.plan?.impacted_files || []).filter((f: any) => f.action !== 'delete');
  if (!targets.length) return { files: [], commit_sha: null };

  await updateTask(base44, task.id, { status: 'implementing' });

  // Read existing files that will be modified
  const existingPaths = targets.filter((t: any) => t.action === 'modify').map((t: any) => t.path);
  const existing = existingPaths.length
    ? await readRepoFiles(ghToken, project.repo_full_name, branch)
    : [];

  // All paths in the project for context
  const allPaths = [...new Set([
    ...(project.file_index || []).map((f: any) => f.path),
    ...(project.files || []).map((f: any) => f.path),
    ...targets.map((t: any) => t.path),
  ])];

  const res = await callDeepSeek(
    implementPrompt(
      project,
      project.architecture,
      targets.map((t: any) => ({ path: t.path, summary: t.summary, action: t.action })),
      allPaths,
      existing.filter((f: any) => existingPaths.includes(f.path)),
      task.request,
    ),
    GEN_SCHEMA,
  );

  const generated = (res.files || [])
    .map((f: any) => ({ path: String(f?.path || '').trim(), content: String(f?.content ?? '') }))
    .filter((f: any) => f.path && f.content.trim());

  if (!generated.length) throw new Error('The AI returned no file contents. Retrying may help.');

  const message = generated.length === 1
    ? `Update ${generated[0].path}`
    : `Update ${generated.length} files: ${generated.map((f: any) => f.path).join(', ')}`;
  const sha = await commitFiles(ghToken, project.repo_full_name, branch, generated, message);

  // Update task changes
  const changes = generated.map((f: any) => ({
    path: f.path,
    action: targets.find((t: any) => t.path === f.path)?.action || 'modify',
    status: 'pushed',
    summary: targets.find((t: any) => t.path === f.path)?.summary || '',
  }));

  // Merge with project files
  const merged = new Map((project.files || []).map((f: any) => [f.path, f]));
  generated.forEach((f: any) => merged.set(f.path, { path: f.path, status: 'pushed' }));

  await base44.entities.CodeProject.update(project.id, {
    files: [...merged.values()],
    last_commit_sha: sha,
    status: 'generating',
  });

  await updateTask(base44, task.id, { changes, commit_sha: sha, status: 'reviewing' });

  return { files: generated, commit_sha: sha };
}

// ─── Step 4: Review the changes ───
// Reads the committed diff and uses DeepSeek to check for issues.
export async function reviewTask(base44: any, task: any, project: any, ghToken: string) {
  if (!task.commit_sha) return { verdict: 'approve', issues: [], summary: 'No changes to review.' };

  await updateTask(base44, task.id, { status: 'reviewing' });

  // Get the diff from GitHub
  const diffFiles = await getCommitDiff(ghToken, project.repo_full_name, task.commit_sha);
  const changedFiles = (diffFiles || [])
    .filter((f: any) => f.status !== 'removed')
    .map((f: any) => ({ path: f.filename, content: f.patch || '' }));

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
  const affected = allFiles.filter((f: any) => issuePaths.includes(f.path) || issuePaths.length === 0);

  if (!affected.length) {
    await updateTask(base44, task.id, { status: 'completed' });
    return { skipped: true, reason: 'no files to repair', review: task.review };
  }

  const res = await callDeepSeek(repairPrompt(project, criticalIssues, affected, project.architecture), GEN_SCHEMA);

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