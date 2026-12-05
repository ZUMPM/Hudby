import { base44 } from "@/api/base44Client";

// Route preview builds to their isolated Edge Function while production keeps the default endpoint.
export async function invokeCodeBuilder(payload = {}) {
  const functionName = String(import.meta.env.VITE_CODEBUILDER_FUNCTION_NAME || "codeBuilder").trim() || "codeBuilder";
  return base44.functions.invoke(functionName, payload);
}

// Calls the Code builder backend and turns failures into readable errors.
export async function codeBuilder(action, payload = {}) {
  try {
    const res = await invokeCodeBuilder({ action, ...payload });
    return res.data;
  } catch (e) {
    const status = Number(e?.response?.status || e?.status || 0);
    const workerResourceLimit = status === 546 || e?.response?.data?.code === "WORKER_RESOURCE_LIMIT";
    const providerError = String(e?.response?.data?.error || e?.message || "Something went wrong");
    const providerUsageUncertain = /provider usage has been recorded|did not repeat the paid generation|could not verify its provider usage|could not safely reconcile its usage|reservation has been retained|may still have been processed|not automatically resubmitted/i.test(providerError);
    const err = Object.assign(
      new Error(workerResourceLimit
        ? "The builder worker reached its execution limit. Your saved progress is safe; click Continue to resume from the next unfinished file."
        : providerError),
      {
        code: workerResourceLimit ? "builder_continue" : providerUsageUncertain ? "provider_usage_uncertain" : e?.response?.data?.code,
        permission_request: e?.response?.data?.permission_request,
        status,
      },
    );
    throw err;
  }
}

// Builder connector calls pause on an explicit permission request, show the same
// in-chat approval surface as normal chat, then retry with a one-call grant.
export async function codeBuilderWithPermission(action, payload = {}, onPermissionRequest) {
  let approvedToolCalls = [];
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      return await codeBuilder(action, { ...payload, approved_tool_calls: approvedToolCalls });
    } catch (error) {
      if (error?.code !== "connector_permission_required" || !error.permission_request) throw error;
      if (typeof onPermissionRequest !== "function") {
        throw new Error("This integration action needs your approval. Retry it from the App Builder so you can review the permission request.");
      }
      const decision = await onPermissionRequest(error.permission_request);
      if (decision === "deny" || !decision) {
        throw Object.assign(new Error(`You denied ${error.permission_request.connector}'s ${error.permission_request.tool_name} action. No further action was taken.`), { code: "connector_permission_denied" });
      }
      if (decision === "always_allow") {
        await codeBuilder("set_connector_tool_permission", {
          connection_id: error.permission_request.connection_id,
          tool_name: error.permission_request.tool_name,
          permission: "allow",
        });
      } else {
        approvedToolCalls = [...approvedToolCalls, {
          connection_id: error.permission_request.connection_id,
          tool_name: error.permission_request.tool_name,
          arguments: error.permission_request.arguments || {},
        }];
      }
    }
  }
  throw new Error("The integration requested approval too many times in one build. Review the integration permissions and try again.");
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const waitForCodeTaskWorker = async (action, payload, onPermissionRequest) => {
  let approvedToolCalls = [];
  for (let permissionAttempt = 0; permissionAttempt < 6; permissionAttempt++) {
    await codeBuilder(action + "_async", { ...payload, approved_tool_calls: approvedToolCalls });
    const deadline = Date.now() + 165000;
    let permissionRequest = null;
    while (Date.now() < deadline) {
      await sleep(1800);
      const response = await codeBuilder("get_task", {
        project_id: payload.project_id,
        task_id: payload.task_id,
      });
      const task = response?.task;
      const worker = task?.plan?.__async_worker || {};
      const workerState = String(worker.state || "");
      if (workerState === "completed") return worker.result || { files: [], remaining: 0 };
      if (workerState === "failed") {
        if (worker.code === "connector_permission_required" && worker.permission_request) {
          permissionRequest = worker.permission_request;
          break;
        }
        throw Object.assign(new Error(worker.error || "The background Code Builder job failed. Saved checkpoints are preserved; click Continue to resume."), {
          // This is a completed worker failure, not a transport failure. Do not
          // retry the entire generation automatically: a provider may have
          // reported billable usage even if it returned no usable file.
          code: worker.code || "builder_continue",
          status: 400,
          retryable: false,
        });
      }
    }
    if (!permissionRequest) {
      throw Object.assign(new Error("The Code Builder worker is still running. Your task and file checkpoints are saved; click Continue to reconnect to its status instead of starting a duplicate generation."), {
        code: "builder_continue",
      });
    }
    if (typeof onPermissionRequest !== "function") {
      throw Object.assign(new Error("This integration action needs your approval. Retry it from the App Builder to review the permission request."), {
        code: "connector_permission_required",
        permission_request: permissionRequest,
      });
    }
    const decision = await onPermissionRequest(permissionRequest);
    if (!decision || decision === "deny") {
      throw Object.assign(new Error(`You denied ${permissionRequest.connector}'s ${permissionRequest.tool_name} action. No further action was taken.`), {
        code: "connector_permission_denied",
      });
    }
    if (decision === "always_allow") {
      await codeBuilder("set_connector_tool_permission", {
        connection_id: permissionRequest.connection_id,
        tool_name: permissionRequest.tool_name,
        permission: "allow",
      });
    } else {
      approvedToolCalls = [...approvedToolCalls, {
        connection_id: permissionRequest.connection_id,
        tool_name: permissionRequest.tool_name,
        arguments: permissionRequest.arguments || {},
      }];
    }
  }
  throw new Error("The integration requested approval too many times in one background build. Review its permissions and click Continue.");
};


export function sanitizeBuildLogs(value, maxLength = 9000) {
  const limit = Math.max(1, Math.min(20000, Math.floor(Number(maxLength) || 9000)));
  return String(value || "")
    .replace(/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gi, "[REDACTED_PRIVATE_KEY]")
    .replace(/Bearer\s+[A-Za-z0-9._~+\/-]+/gi, "Bearer [REDACTED]")
    .replace(/((?:api[_-]?key|secret|token|password|authorization|client[_-]?secret|access[_-]?key)\s*[:=]\s*)["']?[^\s"',;]+/gi, "$1[REDACTED]")
    .replace(/\beyJ[A-Za-z0-9_-]{20,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/g, "[REDACTED_JWT]")
    .slice(-limit);
}

function isLocalWorkspaceProject(project) {
  return Boolean(project && (
    !project.repo_full_name ||
    project.hosting_provider === "local" ||
    project.source_settings?.__execution_mode === "local"
  ));
}

function mergeConnectorIds(...values) {
  const ids = [];
  for (const value of values) {
    if (Array.isArray(value)) ids.push(...value);
    else if (value instanceof Set) ids.push(...Array.from(value));
  }
  return [...new Set(ids.filter((id) => typeof id === "string" && id.length > 0))];
}

// Transient errors (network blips, slow AI, provider 5xx) shouldn't stop a whole build.
// Retry up to 3 times with backoff. Auth, rate-limit, and insufficient-credit errors are not retried.
const FATAL_CODES = new Set(["github_rate_limit", "github_reconnect", "github_branch_changed", "github_conflict", "netlify_reconnect", "cloudflare_reconnect", "cloudflare_git_setup", "cloudflare_git_reinstall", "insufficient_credits", "rate_limit", "user_concurrency", "output_limit", "builder_continue", "provider_usage_uncertain"]);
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


// Deploy an imported GitHub repository as-is. This path deliberately skips the AI
// planner and file generator: existing repositories (including plain index.html
// sites) should be published from their current branch without being rewritten.
/**
 * @param {{
 *   projectId: string,
 *   log?: (type: string, message: string, tag?: string) => void,
 *   stopped?: () => boolean,
 *   onProject?: (project: any) => void,
 * }} options
 */
export async function deployExistingRepository({ projectId, log = () => {}, stopped = () => false, onProject = () => {} }) {
  const refresh = async () => {
    const project = await base44.entities.CodeProject.get(projectId);
    onProject(project);
    return project;
  };
  let project = await refresh();
  if (!project?.repo_full_name) throw new Error("The selected Code project has no connected GitHub repository.");
  const provider = project.hosting_provider === "cloudflare" ? "Cloudflare Pages" : "Netlify";

  if (!project.netlify_linked || !project.site_id || !project.site_name) {
    log("progress", `Creating the ${provider} project and linking your existing GitHub repository…`, "deploy");
    await retryWithBackoff(() => codeBuilder("link_hosting", { project_id: projectId }));
    project = await refresh();
  }
  if (!project.netlify_linked || !project.site_id || !project.site_name) {
    throw new Error(`${provider} did not finish linking to the GitHub repository. Check the provider connection and try again.`);
  }
  if (stopped()) return null;

  const head = await codeBuilder("repo_head", { project_id: projectId });
  const commitSha = String(head?.commit_sha || "");
  if (!commitSha) throw new Error("Hudby could not read the latest commit from the selected GitHub branch.");
  const updated = await base44.entities.CodeProject.update(projectId, {
    last_commit_sha: commitSha,
    status: "deploying",
    deploy_status: "building",
    deploy_id: "",
    error_message: "",
  });
  onProject(updated);
  if (project.hosting_provider === "cloudflare") {
    log("progress", "Starting the first Cloudflare Pages deployment from the selected GitHub branch…", "deploy");
    await retryWithBackoff(() => codeBuilder("ensure_cloudflare_deployment", {
      project_id: projectId,
      commit_sha: commitSha,
    }));
  }
  log("progress", `Waiting for ${provider} to publish the existing GitHub commit…`, "deploy");

  let consecutiveErrors = 0;
  let waitingLogged = false;
  let buildingLogged = false;
  for (let attempt = 0; attempt < 90; attempt++) {
    if (stopped()) return null;
    if (attempt > 0) await sleep(4000);
    let status;
    try {
      status = await codeBuilder("deploy_status", { project_id: projectId, commit_sha: commitSha });
      consecutiveErrors = 0;
    } catch (error) {
      if (++consecutiveErrors >= 3) throw error;
      continue;
    }
    if (status?.status === "published" && status.url) {
      await refresh();
      log("progress", `✓ Live at ${status.url}`, "deploy");
      return status.url;
    }
    if (status?.status === "failed") {
      throw new Error(status.error || `${provider} reported that the existing repository deployment failed.`);
    }
    if (status?.status === "building" && !buildingLogged) {
      buildingLogged = true;
      log("progress", `${provider} is building the existing repository…`, "deploy");
    } else if (status?.status === "waiting" && !waitingLogged) {
      waitingLogged = true;
      log("progress", `${provider} is preparing the first deployment from GitHub…`, "deploy");
    }
  }

  log("progress", `${provider} has not reported a completed deployment yet. The repository and hosting connection are saved; you can select the provider again to check the deployment status.`, "resume");
  return null;
}

// Build flow: GitHub repo → hosting linked to the repo → plan → checkpoint files individually → one final commit.
// That single commit has no [skip netlify], so the hosting provider deploys straight from it — no separate publish commit.
// `resume: true` continues from the next unwritten file if a build was interrupted.
async function orchestrateLocalWorkspace({
  project,
  projectId,
  message,
  isNew,
  resume,
  model,
  costTier,
  costTierExplicit,
  log,
  stopped,
  onProject,
  activeConnectors,
  botId,
  requestId,
  onPermissionRequest,
}) {
  const refresh = async () => {
    const updated = await base44.entities.CodeProject.get(projectId);
    onProject(updated);
    return updated;
  };
  let task = null;

  if (resume && project.current_task_id) {
    const result = await codeBuilder("get_task", { task_id: project.current_task_id });
    if (result.task?.plan?.impacted_files?.length) {
      task = result.task;
      if (task.status === "completed") {
        log("progress", "Your local workspace build is already complete. You can continue editing or ask for another change.", "workspace");
        return { local: true, completed: true };
      }
      log("progress", "Resuming the saved local workspace task...", "resume");
    }
  }

  if (!task) {
    const useSavedInitialPlan = isNew || (
      resume &&
      !project.current_task_id &&
      Array.isArray(project.plan?.files) &&
      project.plan.files.length > 0 &&
      Array.isArray(project.files) &&
      project.files.length > 0 &&
      project.files.every((file) => file.status === "pending")
    );
    const taskRequestId = requestId || projectId + "-" + Date.now();
    const result = await retryWithBackoff(() => codeBuilderWithPermission("start_task", {
      project_id: projectId,
      request_id: taskRequestId,
      message: message || project.description,
      use_plan: useSavedInitialPlan,
      active_connectors: mergeConnectorIds(activeConnectors, project.active_connectors),
      bot_id: botId,
      model,
      cost_tier: costTier,
      cost_tier_explicit: costTierExplicit === true,
    }, onPermissionRequest));
    if (!result.task_id) return { local: true, noChanges: true, reply: result.plan?.reply || "Got it." };
    task = (await codeBuilder("get_task", { task_id: result.task_id })).task;
    if (!task?.plan?.impacted_files?.length) return { local: true, noChanges: true };
    const fileList = task.plan.impacted_files
      .map((file) => (file.action === "create" ? "+" : file.action === "delete" ? "-" : "~") + file.path)
      .join(", ");
    log("progress", (result.plan?.summary || "The local workspace plan is ready.") + " Files: " + fileList, "plan");
  }

  if (stopped()) return null;
  const connectors = mergeConnectorIds(activeConnectors, project.active_connectors, task.active_connectors);
  const targets = task.plan.impacted_files || [];
  const alreadySaved = new Set((task.changes || [])
    .filter((change) => change.status === "saved")
    .map((change) => change.path));
  const remainingTargets = targets.filter((target) =>
    target.action === "delete" || !alreadySaved.has(target.path)
  );
  if (remainingTargets.length) {
    log("progress", "Generating and checkpointing files directly in your HUDBY workspace...", "file");
  }

  let remaining = remainingTargets.length;
  let rejectedRemoteShellRequests = 0;
  while (remaining > 0) {
    if (stopped()) return null;
    let result;
    try {
      result = await retryWithBackoff(() => waitForCodeTaskWorker("implement_local_all", {
        project_id: projectId,
        task_id: task.id,
        model,
        cost_tier: costTier,
      cost_tier_explicit: costTierExplicit === true,
        active_connectors: connectors,
        bot_id: botId,
        file_limit: 1,
      }, onPermissionRequest));
    } catch (error) {
      const canContinue = ["builder_continue", "output_limit"].includes(error?.code) ||
        /Earlier file checkpoints are safe|Previous completed files are saved|click Continue to retry/i.test(String(error?.message || ""));
      if (!canContinue) throw error;
      log("progress", "Your completed file checkpoints are safe. Click Continue to resume the unfinished local build.", "resume");
      return null;
    }
    if (result.pending_tool) {
      // Transitional compatibility for the currently deployed CodeBuilder bundle:
      // reject its old shell request without ever starting a Vercel or remote runtime.
      rejectedRemoteShellRequests += 1;
      if (rejectedRemoteShellRequests > 2) {
        throw new Error("The deployed CodeBuilder keeps requesting a removed remote shell. No commands were run; update the CodeBuilder Edge Function before continuing this workspace.");
      }
      const recorded = await retryWithBackoff(() => codeBuilder("agent_tool_result", {
        project_id: projectId,
        task_id: task.id,
        tool_call_id: result.pending_tool.id,
        result: {
          error: "Remote shell execution is disabled in HUDBY local workspaces. Do not request another shell command. Continue by writing complete browser-compatible project files and using the workspace validation tools.",
        },
      }));
      if (!recorded?.ok) {
        throw new Error("The deployed CodeBuilder requested remote shell execution, but HUDBY safely blocked it and could not checkpoint the rejection. No remote command was run; your saved files are preserved.");
      }
      log("progress", "Skipped a legacy remote-shell request. Your workspace files remain local; continuing with file generation and validation.", "agent");
      remaining = Number(result.remaining || 1);
      if (stopped()) return null;
      continue;
    }

    const agentToolLabels = {
      hudby_inspect_project: "Agent inspected project architecture",
      hudby_list_project_files: "Agent indexed workspace files",
      hudby_read_project_file: "Agent read existing source",
      hudby_search_project_files: "Agent searched existing source",
      hudby_write_project_file: "Agent saved a file checkpoint",
      hudby_validate_project_file: "Agent validated the generated file",
      hudby_validate_workspace: "Agent validated workspace dependencies and imports",
    };
    (result.tool_activity || []).forEach((tool) => {
      const label = agentToolLabels[tool.tool_name] || "Agent used " + tool.tool_name;
      log("progress", (tool.ok ? "✓ " : "⚠ ") + label, "agent");
    });
    (result.files || []).forEach((path) => log("progress", "✓ " + path, "file", path));
    remaining = Number(result.remaining || 0);
    if (remaining > 0) log("progress", "Saved task checkpoint. " + remaining + " file(s) remaining...", "file");
    if (stopped()) return null;
  }

  const refreshedTask = await codeBuilder("get_task", { task_id: task.id });
  if (refreshedTask.task?.status !== "completed") {
    throw new Error("The local workspace task did not reach its completed state. Your saved checkpoints are preserved; click Continue to resume.");
  }
  project = await refresh();
  log("progress", "✓ All project files are saved in your private HUDBY workspace. No GitHub or hosting connection was needed.", "workspace");
  log("progress", "Open Preview to run the app inside HUDBY. You can connect GitHub or hosting later if you choose.", "workspace");
  return { local: true, completed: true, project };
}

export async function orchestrate({ projectId, message = "", isNew = false, resume = false, model, costTier = "high", costTierExplicit = false, log, stopped, onProject, activeConnectors, botId, requestId = "", onPermissionRequest }) {
  /** @returns {Promise<any>} */
  const refresh = async () => {
    const p = await base44.entities.CodeProject.get(projectId);
    onProject(p);
    return p;
  };
  let project = await refresh();

  if (isLocalWorkspaceProject(project)) {
    log("progress", "Building directly in your private HUDBY workspace. GitHub and hosting are optional.", "workspace");
    return await orchestrateLocalWorkspace({
      project,
      projectId,
      message,
      isNew,
      resume,
      model,
      costTier,
      costTierExplicit,
      log,
      stopped,
      onProject,
      activeConnectors,
      botId,
      requestId,
      onPermissionRequest,
    });
  }

  log("progress", "Using the connected GitHub repository...", "repo");
  if (stopped()) return null;

  if (!project.netlify_linked || !project.site_id) {
    const provider = project.hosting_provider === 'cloudflare' ? 'Cloudflare Pages' : 'Netlify';
    log("progress", `Connecting a ${provider} project to the repository...`, "deploy");
    const l = await retryWithBackoff(() => codeBuilder("link_hosting", { project_id: projectId }));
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
    // A failed repair task must not simply republish the same broken commit when the
    // user clicks Continue. Fetch the latest provider logs and create a new, bounded
    // repair task with a stable idempotency key instead.
    if (resume && task.status === "error" && project.deploy_status === "failed") {
      const repairAttempt = Number(task.repair_attempts || 0) + 1;
      if (repairAttempt > 3) {
        throw new Error("This project has reached the safe repair-attempt limit. The existing repository and completed files are preserved; review the latest hosting build logs before making another change.");
      }
      let latestLogs = "";
      try {
        const result = await codeBuilder("deploy_logs", { project_id: projectId });
        latestLogs = sanitizeBuildLogs(result.logs, 9000);
      } catch (error) {
        latestLogs = "The latest provider logs could not be retrieved: " + String(error?.message || error);
      }
      const repairMessage = `The previous deployment failed, including after an earlier repair. Diagnose the CURRENT deployment failure using these latest provider logs. Make the smallest safe correction, preserve all existing pages, routes, design and functionality, and do not republish unchanged code.

Previous task: ${task.id}
Previous error: ${project.error_message || task.error || "Hosting build failed."}

Latest provider build logs (secrets redacted):
${latestLogs || "No provider logs were available."}`;
      log("progress", "The previous repair did not pass. I'm retrieving the latest build logs and preparing a fresh, targeted repair...", "repair");
      const repair = await retryWithBackoff(() => codeBuilderWithPermission("start_task", {
        project_id: projectId,
        request_id: `${task.id}-manual-repair-${repairAttempt}`,
        message: repairMessage,
        active_connectors: mergeConnectorIds(activeConnectors, project.active_connectors, task.active_connectors),
        bot_id: botId,
        model,
        cost_tier: costTier,
      cost_tier_explicit: costTierExplicit === true,
        repair_attempts: repairAttempt,
      }, onPermissionRequest));
      if (!repair.task_id) throw new Error(repair.plan?.reply || "Hudby could not create a safe follow-up repair.");
      task = (await codeBuilder("get_task", { task_id: repair.task_id })).task;
      if (!task?.plan?.impacted_files?.length) throw new Error("Hudby could not identify files for the follow-up repair. Review the latest provider logs.");
      project = await refresh();
      log("progress", repair.plan?.summary || "Applying a new targeted deployment repair...", "repair");
    } else {
      log("progress", "Picking up where the build stopped...", "plan");
    }
  } else {
    if (!isNew) log("progress", "Planning the changes...", "plan");
    // If hosting setup failed before the first CodeTask was created, reuse the
    // original saved project plan instead of asking the model to invent a new file list.
    const useSavedInitialPlan = isNew || (
      resume &&
      !project.current_task_id &&
      Array.isArray(project.plan?.files) &&
      project.plan.files.length > 0 &&
      Array.isArray(project.files) &&
      project.files.length > 0 &&
      project.files.every((file) => file.status === "pending")
    );
    const taskRequestId = requestId || `${projectId}-${Date.now()}`;
    const { task_id, plan } = await retryWithBackoff(() => codeBuilderWithPermission("start_task", {
      project_id: projectId,
      request_id: taskRequestId,
      message: message || project.description,
      use_plan: useSavedInitialPlan,
      active_connectors: mergeConnectorIds(activeConnectors, project.active_connectors),
      bot_id: botId,
      model,
      cost_tier: costTier,
      cost_tier_explicit: costTierExplicit === true,
    }, onPermissionRequest));
    if (!task_id) return { reply: plan?.reply || "Got it.", noChanges: true };
    if (!isNew && plan.summary) log("progress", plan.summary, "plan");
    const fileList = plan.impacted_files.map((f) => `${f.action === "create" ? "+" : f.action === "delete" ? "-" : "~"}${f.path}`).join(", ");
    log("progress", `Files: ${fileList}`, "plan");
    task = (await codeBuilder("get_task", { task_id })).task;
  }
  if (stopped()) return null;

  // A failed hosting build gets one bounded, automatic AI repair attempt.
  // Existing repair tasks do not get an unbounded retry loop when resumed.
  const repairBudget = Number(task.repair_attempts || 0) >= 1 ? 0 : 2;
  const providerName = project.hosting_provider === "cloudflare" ? "Cloudflare" : "Netlify";

  for (let attempt = 0; attempt <= repairBudget; attempt++) {
    const files = task.plan.impacted_files || [];
    const pushed = new Set((task.changes || []).filter((c) => c.status === "pushed").map((c) => c.path));
    const todo = files.filter((f) => !pushed.has(f.path));
    if (todo.length) {
      log("progress", `Generating ${todo.length} file${todo.length > 1 ? "s" : ""}...`, "file");
      const taskConnectors = mergeConnectorIds(activeConnectors, project.active_connectors, task.active_connectors);
      let remaining = todo.length;
      while (remaining > 0) {
        if (stopped()) return null;
        let r;
        try {
          r = await retryWithBackoff(() => waitForCodeTaskWorker("implement_all", {
            project_id: projectId, task_id: task.id, model, cost_tier: costTier,
      cost_tier_explicit: costTierExplicit === true, active_connectors: taskConnectors, bot_id: botId, file_limit: 1,
          }, onPermissionRequest));
        } catch (error) {
          const canContinue = ["builder_continue", "output_limit"].includes(error?.code) ||
            /Earlier files are safely saved|Previous completed files are saved|click Continue to retry/i.test(String(error?.message || ""));
          if (!canContinue) throw error;
          log("progress", "I've saved the completed work. Next I'll retry the unfinished file, finish the site, and publish it. Click Continue to resume.", "resume");
          return null;
        }
        (r.files || []).forEach((path) => log("progress", `✓ ${path}`, "file", path));
        remaining = Number(r.remaining || 0);
        if (remaining > 0) log("progress", `Saved progress. ${remaining} file${remaining === 1 ? "" : "s"} remaining...`, "file");
      }
      task = (await codeBuilder("get_task", { task_id: task.id })).task || task;
    }
    if (stopped()) return null;

    log("progress", `Publishing to GitHub — ${providerName} deploys it automatically...`, "deploy");
    const { commit_sha } = await codeBuilder("publish", { project_id: projectId, task_id: task.id });
    project = await refresh();

    let failures = 0;
    let last = "waiting";
    let failureMessage = "";
    for (let i = 0; i < 75; i++) {
      if (stopped()) return null;
      await sleep(4000);
      let status;
      try {
        status = await codeBuilder("deploy_status", { project_id: projectId, commit_sha });
        failures = 0;
      } catch (error) {
        if (++failures >= 3) throw error;
        continue;
      }
      if (status.status === "published") {
        log("progress", `✓ Live at ${status.url}`, "deploy");
        await refresh();
        return status.url;
      }
      if (status.status === "failed") {
        failureMessage = status.error || `${providerName} build failed.`;
        break;
      }
      if (status.status === "building" && last !== "building") {
        log("progress", `${providerName} is building your site...`, "deploy");
      }
      last = status.status;
    }

    if (!failureMessage) {
      log("progress", last === "waiting"
        ? `Your GitHub repository and ${providerName} connection are ready. ${providerName} hasn't picked up the latest push yet; click Continue and I'll check again.`
        : `${providerName} is still building your site. Your repository and hosting connection are saved; click Continue and I'll check the deployment again.`, "resume");
      return null;
    }

    if (attempt >= repairBudget) {
      let finalLogs = "";
      try {
        const result = await codeBuilder("deploy_logs", { project_id: projectId });
        const lines = sanitizeBuildLogs(result.logs, 9000).split(/\r?\n/).filter(Boolean);
        const diagnosticLines = lines.filter((line) =>
          /error|failed|cannot find|could not resolve|expected|syntax|missing|unresolved/i.test(line)
        ).slice(0, 8);
        const tailLines = lines.slice(-8);
        finalLogs = [...new Set([...diagnosticLines, ...tailLines])].join("\n").slice(-2400);
      } catch {
        // Keep the provider's status message when its log endpoint is unavailable.
      }
      throw new Error(failureMessage + (finalLogs ? "\n\nLatest build output:\n" + finalLogs : ""));
    }

    log("progress", `${providerName} reported a build error. I'm reading the logs and attempting an automatic repair...`, "repair");
    let rawLogs = "";
    try {
      const result = await codeBuilder("deploy_logs", { project_id: projectId });
      rawLogs = String(result.logs || "");
    } catch (error) {
      rawLogs = `Could not retrieve provider logs: ${error?.message || "unknown error"}`;
    }
    // Redact common credential formats before build output is sent to the AI.
    const safeLogs = sanitizeBuildLogs(rawLogs, 9000);
    const repairMessage = `The previous deployment failed. Diagnose the real build failure and make the smallest safe fix. Preserve the existing app, database schema, integrations, design system and working behaviour. Do not remove functionality to make the build pass.

Deployment error: ${failureMessage}

Provider build logs (secrets redacted):
${safeLogs || "No build logs were available."}`;
    const connectors = mergeConnectorIds(activeConnectors, project.active_connectors, task.active_connectors);
    const repair = await retryWithBackoff(() => codeBuilderWithPermission("start_task", {
      project_id: projectId,
      request_id: `${task.id}-repair-1`,
      message: repairMessage,
      active_connectors: connectors,
      bot_id: botId,
      model,
      cost_tier: costTier,
      cost_tier_explicit: costTierExplicit === true,
      repair_attempts: 1,
    }, onPermissionRequest));
    if (!repair.task_id) throw new Error(repair.plan?.reply || "Hudby could not identify a safe repair from the deployment failure.");
    task = (await codeBuilder("get_task", { task_id: repair.task_id })).task;
    if (!task?.plan?.impacted_files?.length) throw new Error("Hudby could not identify any files to repair. Review the deployment logs and try again.");
    project = await refresh();
    log("progress", repair.plan?.summary || "Applying the deployment repair...", "repair");
  }
  return null;
}