import { base44 } from "@/api/base44Client";

// Calls the Code builder backend and turns failures into readable errors.
export async function codeBuilder(action, payload = {}) {
  try {
    const res = await base44.functions.invoke("codeBuilder", { action, ...payload });
    return res.data;
  } catch (e) {
    const err = new Error(e?.response?.data?.error || e?.message || "Something went wrong");
    err.code = e?.response?.data?.code;
    err.status = e?.response?.status || e?.status || 0;
    throw err;
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Transient errors (network blips, slow AI, provider 5xx) shouldn't stop a whole build.
// Retry up to 3 times with backoff. Auth, rate-limit, and insufficient-credit errors are not retried.
const FATAL_CODES = new Set(["github_rate_limit", "github_reconnect", "github_branch_changed", "github_conflict", "netlify_reconnect", "cloudflare_reconnect", "cloudflare_git_setup", "cloudflare_git_reinstall", "insufficient_credits"]);
async function retryWithBackoff(fn, attempts = 3) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try {
      return await fn();
    } catch (e) {
      lastErr = e;
      if (FATAL_CODES.has(e.code)) throw e;
      const status = Number(e?.status || 0);
      const transient = !status || [408, 425, 429, 500, 502, 503, 504].includes(status);
      if (!transient || i === attempts - 1) throw e;
      await sleep(800 * Math.pow(2, i) + Math.floor(Math.random() * 300));
    }
  }
  throw lastErr;
}

// Build flow: GitHub repo → hosting linked to the repo → plan → write ALL files in one AI call → one commit.
// That single commit has no [skip netlify], so the hosting provider deploys straight from it — no separate publish commit.
// `resume: true` continues from the next unwritten file if a build was interrupted.
export async function orchestrate({ projectId, message, isNew, resume, model, log, stopped, onProject, activeConnectors, botId }) {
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

  if (!project.netlify_linked || !project.site_id) {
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
      active_connectors: [...new Set([...(activeConnectors || []), ...(project.active_connectors || [])])],
      bot_id: botId,
    });
    if (!task_id) return { reply: plan?.reply || "Got it.", noChanges: true };
    if (!isNew && plan.summary) log("progress", plan.summary, "plan");
    const fileList = plan.impacted_files.map((f) => `${f.action === "create" ? "+" : f.action === "delete" ? "-" : "~"}${f.path}`).join(", ");
    log("progress", `Files: ${fileList}`, "plan");
    task = (await codeBuilder("get_task", { task_id })).task;
  }
  if (stopped()) return null;

  // Write all files in one AI call — much faster and cheaper than one call per file.
  const files = task.plan.impacted_files || [];
  const pushed = new Set((task.changes || []).filter((c) => c.status === "pushed").map((c) => c.path));
  const todo = files.filter((f) => !pushed.has(f.path));
  if (todo.length) {
    log("progress", `Generating ${todo.length} file${todo.length > 1 ? "s" : ""}...`, "file");
    const taskConnectors = [...new Set([...(activeConnectors || []), ...(task.active_connectors || [])])];
    const r = await retryWithBackoff(() => codeBuilder("implement_all", { project_id: projectId, task_id: task.id, model, active_connectors: taskConnectors, bot_id: botId }));
    (r.files || []).forEach((p) => log("progress", `✓ ${p}`, "file", p));
  }
  if (stopped()) return null;

  // Publish — one GitHub push, which the hosting provider picks up and deploys by itself.
  const providerName = project.hosting_provider === "cloudflare" ? "Cloudflare" : "Netlify";
  log("progress", `Publishing to GitHub — ${providerName} deploys it automatically...`, "deploy");
  const { commit_sha } = await codeBuilder("publish", { project_id: projectId, task_id: task.id });
  await refresh();

  // Watch the hosting provider (read-only).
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
    if (s.status === "building" && last !== "building") log("progress", `${providerName} is building your site...`, "deploy");
    last = s.status;
  }
  log("progress", last === "waiting"
    ? `${providerName} hasn't picked up the GitHub push yet. The preview appears here once it deploys.`
    : `${providerName} is still building. The preview appears here once it finishes.`, "deploy");
  return null;
}