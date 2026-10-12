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

// One slow AI response shouldn't stop a whole build — retry the step once (never on auth/rate-limit errors).
async function retryOnce(fn) {
  try {
    return await fn();
  } catch (e) {
    if (["github_rate_limit", "github_reconnect", "netlify_reconnect", "insufficient_credits"].includes(e.code)) throw e;
    await sleep(2000);
    return fn();
  }
}

// Build flow: GitHub repo → Netlify linked to the repo → plan → write files → one publish commit.
// Netlify deploys on its own from that GitHub push; this only watches the result.
// Every file is committed as soon as it's written, so `resume: true` continues from the next unwritten file.
export async function orchestrate({ projectId, message, isNew, resume, model, log, stopped, onProject, activeConnectors }) {
  const refresh = async () => {
    const p = await base44.entities.CodeProject.get(projectId);
    onProject(p);
    return p;
  };
  let project = await refresh();

  if (!project.repo_full_name) {
    log("progress", "Creating a private GitHub repository...", "repo");
    const r = await codeBuilder("create_repo", { project_id: projectId });
    log("progress", `✓ Repository ready: ${r.repo_full_name}`, "repo");
    project = await refresh();
  }
  if (stopped()) return null;

  if (!project.netlify_linked) {
    const provider = project.hosting_provider === 'cloudflare' ? 'Cloudflare Pages' : 'Netlify';
    log("progress", `Connecting a ${provider} project to the repository...`, "deploy");
    const l = await codeBuilder("link_hosting", { project_id: projectId });
    log("progress", `✓ ${provider} project "${l.site_name}" deploys automatically from GitHub`, "deploy");
    project = await refresh();
  }
  if (stopped()) return null;

  // Continue the unfinished task, or plan a new one.
  let task = null;
  if (resume && project.current_task_id) {
    const r = await codeBuilder("get_task", { task_id: project.current_task_id });
    if (r.task?.plan?.impacted_files?.length) task = r.task;
  }

  if (task) {
    log("progress", "Picking up where the build stopped...", "plan");
  } else {
    if (!isNew) log("progress", "Planning the changes...", "plan");
    const { task_id, plan } = await codeBuilder("start_task", {
      project_id: projectId,
      message: message || project.description,
      use_plan: isNew,
      active_connectors: activeConnectors ? [...activeConnectors] : undefined,
    });
    if (!task_id) return { reply: plan?.reply || "Got it.", noChanges: true };
    if (!isNew && plan.summary) log("progress", plan.summary, "plan");
    const fileList = plan.impacted_files.map((f) => `${f.action === "create" ? "+" : f.action === "delete" ? "-" : "~"}${f.path}`).join(", ");
    log("progress", `Files: ${fileList}`, "plan");
    task = (await codeBuilder("get_task", { task_id })).task;
  }
  if (stopped()) return null;

  // Write files — one request each, committed right away (Netlify ignores these commits).
  const files = task.plan.impacted_files.filter((f) => f.action !== "delete");
  const pushed = new Set((task.changes || []).filter((c) => c.status === "pushed").map((c) => c.path));
  const todo = files.filter((f) => !pushed.has(f.path));
  const doneCount = files.length - todo.length;
  if (doneCount && todo.length) log("progress", `✓ ${doneCount} of ${files.length} files already written`, "file");

  for (let i = 0; i < todo.length; i++) {
    if (stopped()) return null;
    const f = todo[i];
    log("progress", `Writing ${f.path} (${doneCount + i + 1}/${files.length})...`, "file", f.path);
    await retryOnce(() => codeBuilder("implement_file", { project_id: projectId, task_id: task.id, path: f.path, model, active_connectors: activeConnectors ? [...activeConnectors] : undefined }));
    log("progress", `✓ ${f.path}`, "file", f.path);
  }
  if (stopped()) return null;

  // Publish — one GitHub push, which Netlify picks up and deploys by itself.
  log("progress", "Publishing to GitHub — Netlify deploys it automatically...", "deploy");
  const { commit_sha } = await codeBuilder("publish", { project_id: projectId, task_id: task.id });
  await refresh();

  // Watch Netlify (read-only).
  let failures = 0;
  let last = "waiting";
  for (let i = 0; i < 75; i++) {
    if (stopped()) return null;
    await sleep(4000);
    let s;
    try {
      s = await codeBuilder("deploy_status", { project_id: projectId, commit_sha });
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
    if (s.status === "building" && last !== "building") log("progress", "Netlify is building your site...", "deploy");
    last = s.status;
  }
  log("progress", last === "waiting"
    ? "Netlify hasn't picked up the GitHub push yet. The preview appears here once it deploys."
    : "Netlify is still building. The preview appears here once it finishes.", "deploy");
  return null;
}