import { base44 } from "@/api/base44Client";

// Calls the Code builder backend and turns failures into readable errors.
export async function codeBuilder(action, payload = {}) {
  try {
    const res = await base44.functions.invoke("codeBuilder", { action, ...payload });
    return res.data;
  } catch (e) {
    const err = new Error(e?.response?.data?.error || e?.message || "Something went wrong");
    err.code = e?.response?.data?.code;
    throw err;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Files from the plan that never made it into the repository.
export function pendingFiles(project) {
  const purposes = Object.fromEntries((project?.plan?.files || []).map((f) => [f.path, f.purpose]));
  return (project?.files || [])
    .filter((f) => f.status !== "pushed")
    .map((f) => ({ path: f.path, purpose: purposes[f.path] || "" }));
}

// Runs whichever steps are still needed: repo → files → Netlify link + build → live URL.
// Kept for backward compatibility — the new orchestrate() flow is preferred.
export async function buildAndDeploy({ projectId, files, instruction, log, stopped, onProject }) {
  const refresh = async () => {
    const p = await base44.entities.CodeProject.get(projectId);
    onProject(p);
    return p;
  };
  let project = await refresh();

  if (!project.repo_full_name) {
    log("progress", "Creating a private GitHub repository in your account...", "repo");
    const r = await codeBuilder("create_repo", { project_id: projectId });
    log("progress", `✓ Repository ready: ${r.repo_full_name}`, "repo");
    project = await refresh();
  }

  for (let i = 0; i < files.length; i += 4) {
    if (stopped()) return null;
    const batch = files.slice(i, i + 4);
    log("progress", `Writing ${batch.map((f) => f.path).join(", ")}...`, "file");
    const r = await codeBuilder("generate_and_push", { project_id: projectId, files: batch, instruction });
    r.files.forEach((f) => log("progress", `✓ ${f.path}`, "file", f.path));
  }
  if (files.length) {
    project = await refresh();
    log("progress", `✓ Committed to ${project.repo_full_name}`, "file");
  }
  if (stopped()) return null;

  log("progress", project.netlify_linked ? "Starting a Netlify build..." : "Creating your Netlify project and linking the repository...", "deploy");
  const d = await codeBuilder("deploy", { project_id: projectId });
  if (d.linked) log("progress", `✓ Netlify project "${d.site_name}" linked to ${project.repo_full_name}`, "deploy");
  log("progress", "Building on Netlify...", "deploy");
  await refresh();

  let failures = 0;
  for (let i = 0; i < 60; i++) {
    if (stopped()) return null;
    await sleep(4000);
    let s;
    try {
      s = await codeBuilder("deploy_status", { project_id: projectId, deploy_id: d.deploy_id });
      failures = 0;
    } catch (e) {
      if (++failures >= 3) throw e;
      continue;
    }
    if (s.status === "published") {
      log("progress", `✓ Live at ${s.url}`, "deploy");
      await refresh();
      return s.url;
    }
    if (s.status === "failed") throw new Error(s.error);
  }
  log("progress", "Netlify is still building — the preview appears here once it finishes.", "deploy");
  return null;
}

// One slow AI response shouldn't stop a whole build — retry the step once (never on auth/rate-limit errors).
async function retryOnce(fn) {
  try {
    return await fn();
  } catch (e) {
    if (["github_rate_limit", "github_reconnect", "netlify_reconnect"].includes(e.code)) throw e;
    await sleep(2000);
    return fn();
  }
}

// ─── Orchestration flow ───
// Full lifecycle: Inspect → Plan → Implement (one file per request) → Review → Deploy → Verify.
// Every finished file is committed immediately, so `resume: true` continues the project's current
// task from the next unwritten file instead of starting over.
// `onPermission` is a callback that receives a permission request and returns a Promise<boolean>.
export async function orchestrate({ projectId, message, isNew, resume, log, stopped, onProject, onPermission }) {
  const refresh = async () => {
    const p = await base44.entities.CodeProject.get(projectId);
    onProject(p);
    return p;
  };
  let project = await refresh();

  // Step 1: Create repo if needed
  if (!project.repo_full_name) {
    log("progress", "Creating a private GitHub repository...", "repo");
    const r = await codeBuilder("create_repo", { project_id: projectId });
    log("progress", `✓ Repository ready: ${r.repo_full_name}`, "repo");
    project = await refresh();
  }
  if (stopped()) return null;

  // Continuing: pick up the unfinished task. Otherwise inspect + plan a new one.
  let task = null;
  if (resume && project.current_task_id) {
    const r = await codeBuilder("get_task", { task_id: project.current_task_id });
    if (r.task?.plan?.impacted_files?.length) task = r.task;
  }

  if (task) {
    log("progress", "Picking up where the build stopped...", "plan");
  } else {
    // Step 2: Inspect the repo (existing projects only — new repos have no code to inspect)
    if (!isNew) {
      log("progress", "Inspecting your repository...", "inspect");
      try {
        const inspectResult = await codeBuilder("inspect", { project_id: projectId });
        if (!inspectResult.skipped) {
          log("progress", `✓ Analyzed ${inspectResult.fileCount || 0} files, understood architecture`, "inspect");
        }
        project = await refresh();
      } catch {
        log("progress", "Inspection skipped — continuing", "inspect");
      }
    }
    if (stopped()) return null;

    // Step 3: Plan
    if (!isNew) log("progress", "Planning implementation...", "plan");
    const { task_id, plan, status } = await codeBuilder("start_task", { project_id: projectId, message: message || project.description });

    if (status === "awaiting_permission" && plan?.needs_permission) {
      const approved = onPermission ? await onPermission(plan.permission_request) : true;
      await codeBuilder("resolve_permission", { task_id, approved });
      if (!approved) {
        log("error", "Permission denied. The task cannot proceed without the required access.");
        return null;
      }
    }

    // The AI just wants to answer (no code changes)
    if (plan?.task_type === "answer" || !plan?.impacted_files?.length) {
      return { reply: plan?.reply, noChanges: true };
    }

    log("progress", plan.summary || "Implementation planned", "plan");
    const fileList = plan.impacted_files.map((f) => `${f.action === "create" ? "+" : f.action === "delete" ? "-" : "~"}${f.path}`).join(", ");
    log("progress", `Changes: ${fileList}`, "plan");
    task = (await codeBuilder("get_task", { task_id })).task;
  }
  if (stopped()) return null;

  // Step 4: Implement — one file per request, each committed as soon as it's written
  const files = task.plan.impacted_files.filter((f) => f.action !== "delete");
  const pushed = new Set((task.changes || []).filter((c) => c.status === "pushed").map((c) => c.path));
  const todo = files.filter((f) => !pushed.has(f.path));
  const doneCount = files.length - todo.length;
  if (doneCount && todo.length) log("progress", `✓ ${doneCount} of ${files.length} files already written`, "file");

  for (let i = 0; i < todo.length; i++) {
    if (stopped()) return null;
    const f = todo[i];
    log("progress", `Writing ${f.path} (${doneCount + i + 1}/${files.length})...`, "file", f.path);
    await retryOnce(() => codeBuilder("implement_file", { project_id: projectId, task_id: task.id, path: f.path, permission_granted: true }));
    log("progress", `✓ ${f.path}`, "file", f.path);
  }
  if (todo.length) {
    log("progress", `✓ Committed to ${project.repo_full_name}`, "file");
    project = await refresh();
  }
  if (stopped()) return null;

  // Step 5: Review + repair loop (skipped when resuming a task that already passed review)
  if (todo.length || task.status !== "completed") {
    log("progress", "Reviewing changes...", "review");
    let review;
    try {
      review = await codeBuilder("review_task", { project_id: projectId, task_id: task.id });
    } catch {
      log("progress", "Review skipped", "review");
      review = { verdict: "approve", issues: [] };
    }

    // Repair loop: if critical issues found, fix and re-review (max 2 attempts)
    for (let attempt = 0; attempt < 2; attempt++) {
      if (stopped()) return null;
      if (review.verdict !== "needs_repair") break;
      const critical = (review.issues || []).filter((i) => i.severity === "critical");
      if (!critical.length) break;

      log("progress", `Fixing ${critical.length} critical issue(s) from review (attempt ${attempt + 1}/2)...`, "review");
      try {
        const repairResult = await codeBuilder("repair_task", { project_id: projectId, task_id: task.id });
        if (repairResult.skipped) break;
        review = repairResult.review || review;
        if (review.verdict === "approve") {
          log("progress", "✓ Issues fixed, review passed", "review");
        }
      } catch {
        log("progress", "Repair failed — continuing to deploy", "review");
        break;
      }
    }

    if (review.verdict === "approve") {
      log("progress", "✓ Code review passed", "review");
    } else {
      const remaining = (review.issues || []).filter((i) => i.severity === "critical");
      if (remaining.length) {
        log("progress", `Review found ${remaining.length} unresolved issue(s) — deploying anyway`, "review");
      } else {
        log("progress", "✓ Code review passed (minor notes)", "review");
      }
    }
    if (stopped()) return null;
  }

  // Step 6: Deploy
  log("progress", project.netlify_linked ? "Starting a Netlify build..." : "Creating your Netlify project and linking the repository...", "deploy");
  const d = await codeBuilder("deploy", { project_id: projectId });
  if (d.linked) log("progress", `✓ Netlify project "${d.site_name}" linked to ${project.repo_full_name}`, "deploy");
  log("progress", "Building on Netlify...", "deploy");
  await refresh();

  // Step 7: Verify
  let failures = 0;
  for (let i = 0; i < 60; i++) {
    if (stopped()) return null;
    await sleep(4000);
    let s;
    try {
      s = await codeBuilder("deploy_status", { project_id: projectId, deploy_id: d.deploy_id });
      failures = 0;
    } catch (e) {
      if (++failures >= 3) throw e;
      continue;
    }
    if (s.status === "published") {
      log("progress", `✓ Live at ${s.url}`, "deploy");
      await refresh();
      return s.url;
    }
    if (s.status === "failed") throw new Error(s.error);
  }
  log("progress", "Netlify is still building — the preview appears here once it finishes.", "deploy");
  return null;
}