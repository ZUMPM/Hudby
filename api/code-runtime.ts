import { Sandbox } from "@vercel/sandbox";
import { createClient } from "@supabase/supabase-js";
import { createHash } from "node:crypto";
import { normalizeCodeProjectFiles } from "../src/lib/codeProjectFiles.js";
import {
  buildRuntimeScripts,
  getRuntimeAllowedDomains,
  getSandboxName,
  isMfaStepUpRequired,
  mergePreservedWorkspaceFiles,
  getSandboxOwnerTag,
  getStaleWorkspacePaths,
  getWorkspaceManifest,
} from "./code-runtime-utils.js";

const SANDBOX_IMAGE = "vercel/sandbox/node:24";
const SANDBOX_TIMEOUT_MS = 15 * 60 * 1000;
const SANDBOX_EXTEND_THRESHOLD_MS = 10 * 60 * 1000;
const SANDBOX_EXTEND_BY_MS = 5 * 60 * 1000;
const SNAPSHOT_RETENTION_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_COMMAND_LENGTH = 2000;
const MAX_COMMAND_TIMEOUT_MS = 25000;
const MAX_LOG_LENGTH = 8000;
const SANDBOX_CWD = "/vercel/sandbox";

class HttpError extends Error {
  readonly statusCode: number;

  constructor(message: string, statusCode: number) {
    super(message);
    this.name = "HttpError";
    this.statusCode = statusCode;
  }
}

type ExistingCodeProjectFileRow = {
  id: string;
  path: string;
  content: string;
  revision: number | null;
};

function safeError(error) {
  return String(error?.message || "The workspace runtime request failed.")
    .replace(/Bearer\s+\S+/gi, "Bearer [redacted]")
    .replace(/(?:sk|or)-[A-Za-z0-9_-]{12,}/g, "[redacted]")
    .slice(0, 1000);
}

function response(res, status, body) {
  res.setHeader("Cache-Control", "no-store");
  return res.status(status).json(body);
}

function isMissingRuntimeSchema(error) {
  return ["42P01", "42883", "PGRST202", "PGRST205"].includes(String(error?.code || ""));
}

function isMissingSandbox(error) {
  return Number(error?.statusCode || error?.status) === 404 ||
    String(error?.code || "").toLowerCase() === "not_found";
}

function createUserSupabase(token) {
  const url = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL;
  const anonKey = process.env.VITE_SUPABASE_ANON_KEY || process.env.SUPABASE_ANON_KEY;
  if (!url || !anonKey) throw new Error("Supabase runtime configuration is missing.");
  return createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
    global: { headers: { Authorization: "Bearer " + token } },
  });
}

async function authenticate(req) {
  const header = req.headers?.authorization;
  const authorization = Array.isArray(header) ? header[0] : header;
  const token = typeof authorization === "string" && authorization.startsWith("Bearer ")
    ? authorization.slice(7).trim()
    : "";
  if (!token) {
    throw new HttpError("Authentication required.", 401);
  }

  const supabase = createUserSupabase(token);
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data?.user?.id) {
    throw new HttpError("Your session is invalid or has expired.", 401);
  }
  const { data: assurance, error: assuranceError } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel(token);
  if (assuranceError) {
    throw new HttpError("Unable to verify your multi-factor authentication status.", 401);
  }
  if (isMfaStepUpRequired(assurance)) {
    throw new HttpError("Complete multi-factor authentication before accessing this workspace.", 403);
  }
  return { supabase, user: data.user };
}

async function loadOwnedProject(supabase, user, projectId) {
  const { data, error } = await supabase
    .from("code_projects")
    .select("id,created_by_id,mode,code_files,source_settings")
    .eq("id", projectId)
    .maybeSingle();
  if (error) throw error;
  if (!data || data.created_by_id !== user.id) {
    throw new HttpError("Project not found.", 404);
  }
  if (!["builder", "code"].includes(data.mode)) {
    throw new HttpError("This project does not support a code workspace runtime.", 400);
  }
  return data;
}

async function loadWorkspaceFiles(supabase, user, project) {
  const { data, error } = await supabase
    .from("code_project_files")
    .select("path,content,revision")
    .eq("project_id", project.id)
    .eq("user_id", user.id)
    .order("path", { ascending: true });

  if (error && !isMissingRuntimeSchema(error)) throw error;
  const rows = !error && Array.isArray(data) ? data : [];
  const source = rows.length
    ? rows.map((row) => ({ path: row.path, content: row.content }))
    : (Array.isArray(project.code_files) ? project.code_files : []);
  const manifest = getWorkspaceManifest(source);

  if (!error && !rows.length && manifest.length) {
    const backfillRows = manifest.map((file) => ({
      project_id: project.id,
      user_id: user.id,
      created_by_id: user.id,
      path: file.path,
      content: file.content,
      revision: 1,
    }));
    const { error: backfillError } = await supabase
      .from("code_project_files")
      .upsert(backfillRows, { onConflict: "project_id,path" });
    if (backfillError) throw backfillError;
  }
  return manifest;
}

async function readSession(supabase, projectId, userId) {
  const { data, error } = await supabase
    .from("code_project_runtime_sessions")
    .select("project_id,user_id,sandbox_name,status,install_status,preview_url,last_error,last_active_at")
    .eq("project_id", projectId)
    .eq("user_id", userId)
    .maybeSingle();
  if (error) throw error;
  return data || null;
}

async function claimSession(supabase, projectId, sandboxName) {
  const { data, error } = await supabase.rpc("claim_code_project_runtime_session", {
    p_project_id: projectId,
    p_sandbox_name: sandboxName,
  });
  if (error) throw error;
  return data;
}

async function updateSession(supabase, projectId, status, installStatus, previewUrl, lastError) {
  const { data, error } = await supabase.rpc("update_code_project_runtime_session", {
    p_project_id: projectId,
    p_status: status,
    p_install_status: installStatus,
    p_preview_url: previewUrl,
    p_last_error: lastError,
  });
  if (error) throw error;
  return data;
}

async function stopOtherOwnerSandboxes(supabase, user, currentProjectId, currentSandboxName) {
  const ownerTag = getSandboxOwnerTag(user.id);
  const listing = await Sandbox.list({
    tags: { "hudby-owner": ownerTag },
    sortBy: "createdAt",
    sortOrder: "desc",
    limit: 50,
  });

  for await (const metadata of listing) {
    if (metadata.name === currentSandboxName || metadata.status === "stopped" || metadata.status === "failed") continue;
    let existing;
    try {
      existing = await Sandbox.get({ name: metadata.name, resume: false });
    } catch (error) {
      if (isMissingSandbox(error)) continue;
      throw error;
    }
    if (existing && existing.status !== "stopped" && existing.status !== "failed") {
      await existing.stop();
    }
  }

  const { data: sessions, error } = await supabase
    .from("code_project_runtime_sessions")
    .select("project_id")
    .eq("user_id", user.id)
    .neq("project_id", currentProjectId);
  if (error) throw error;

  for (const session of sessions || []) {
    await updateSession(supabase, session.project_id, "stopped", null, null, null);
  }
}

async function readSandboxText(sandbox, path) {
  try {
    const value = await sandbox.fs.readFile(path);
    return typeof value === "string" ? value : new TextDecoder().decode(value);
  } catch {
    return "";
  }
}

function getWorkspaceHash(files) {
  return createHash("sha256")
    .update(JSON.stringify(files.map((file) => [file.path, file.content])))
    .digest("hex");
}

async function prepareSandbox(sandbox, files, workspaceHash) {
  await sandbox.runCommand({
    cmd: "mkdir",
    args: ["-p", SANDBOX_CWD + "/.hudby"],
    cwd: SANDBOX_CWD,
    timeoutMs: 5000,
  });

  const manifestPath = SANDBOX_CWD + "/.hudby/manifest.json";
  let previousPaths = [];
  try {
    const parsed = JSON.parse(await readSandboxText(sandbox, manifestPath));
    if (Array.isArray(parsed)) previousPaths = parsed;
  } catch {
    previousPaths = [];
  }

  const currentPaths = files.map((file) => file.path);
  const stalePaths = getStaleWorkspacePaths(previousPaths, currentPaths);
  if (stalePaths.length) {
    const removed = await sandbox.runCommand({
      cmd: "rm",
      args: ["-f", "--", ...stalePaths.map((path) => SANDBOX_CWD + "/" + path)],
      cwd: SANDBOX_CWD,
      timeoutMs: 10000,
    });
    if (removed.exitCode !== 0) throw new Error("Unable to remove deleted workspace files from the runtime.");
  }

  const sourceFiles = files.map((file) => ({
    path: SANDBOX_CWD + "/" + file.path,
    content: file.content,
  }));
  if (sourceFiles.length) await sandbox.writeFiles(sourceFiles);
  await sandbox.writeFiles([
    { path: manifestPath, content: JSON.stringify(currentPaths) },
    { path: SANDBOX_CWD + "/.hudby/source-hash", content: workspaceHash },
  ]);

  const scripts = buildRuntimeScripts();
  await sandbox.writeFiles([
    { path: SANDBOX_CWD + "/.hudby/start-runtime.sh", content: scripts.start },
    { path: SANDBOX_CWD + "/.hudby/static-server.mjs", content: scripts.staticServer },
  ]);

  await sandbox.runCommand({
    cmd: "bash",
    args: [SANDBOX_CWD + "/.hudby/start-runtime.sh"],
    cwd: SANDBOX_CWD,
    detached: true,
  });
}

async function getSandbox(name, ownerTag, sourceSettings) {
  const allowedDomains = getRuntimeAllowedDomains(sourceSettings);

  return Sandbox.getOrCreate({
    name,
    image: SANDBOX_IMAGE,
    resources: { vcpus: 1 },
    timeout: SANDBOX_TIMEOUT_MS,
    persistent: true,
    ports: [3000],
    tags: { "hudby-owner": ownerTag },
    networkPolicy: { allow: allowedDomains },
    snapshotExpiration: SNAPSHOT_RETENTION_MS,
    keepLastSnapshots: { count: 2, expiration: SNAPSHOT_RETENTION_MS },
    resume: true,
    // The request handler prepares the workspace exactly once after getOrCreate.
    // Lifecycle callbacks here would duplicate file writes and start two dev servers.
  });
}

async function maybeExtendSandboxTimeout(sandbox) {
  const expiresAt = sandbox.expiresAt ? new Date(sandbox.expiresAt).getTime() : 0;
  if (expiresAt && expiresAt - Date.now() < SANDBOX_EXTEND_THRESHOLD_MS) {
    await sandbox.extendTimeout(SANDBOX_EXTEND_BY_MS);
  }
}

async function getRuntimeStatus(sandbox) {
  const installStatus = (await readSandboxText(sandbox, SANDBOX_CWD + "/.hudby/install.status")).trim() || "pending";
  const runtimeStatus = (await readSandboxText(sandbox, SANDBOX_CWD + "/.hudby/runtime.status")).trim();
  let healthy = false;

  try {
    const probe = await sandbox.runCommand({
      cmd: "node",
      args: ["-e", "fetch('http://127.0.0.1:3000').then(()=>process.exit(0)).catch(()=>process.exit(1))"],
      cwd: SANDBOX_CWD,
      timeoutMs: 5000,
    });
    healthy = probe.exitCode === 0;
  } catch {
    healthy = false;
  }

  let status = "provisioning";
  if (installStatus === "failed" || runtimeStatus === "failed") status = "error";
  else if (healthy) status = "running";
  else if (installStatus === "installing") status = "installing";
  else if (runtimeStatus === "running") status = "error";

  let previewUrl = null;
  if (healthy && status === "running") {
    try {
      previewUrl = sandbox.domain(3000);
    } catch {
      previewUrl = null;
      status = "provisioning";
    }
  }

  const installLog = await readSandboxText(sandbox, SANDBOX_CWD + "/.hudby/install.log");
  const devLog = await readSandboxText(sandbox, SANDBOX_CWD + "/.hudby/dev.log");
  const lastError = status === "error"
    ? safeError((devLog || installLog).slice(-MAX_LOG_LENGTH) || "The development server failed to start.")
    : null;

  return {
    status,
    installStatus,
    previewUrl,
    lastError,
    logs: {
      install: installLog.slice(-MAX_LOG_LENGTH),
      dev: devLog.slice(-MAX_LOG_LENGTH),
    },
  };
}

async function syncSandboxFilesToSupabase(sandbox, supabase, user, project) {
  const listing = await sandbox.runCommand({
    cmd: "bash",
    args: ["-lc", "find . -type f -not -path '*/node_modules/*' -not -path '*/.git/*' -not -path '*/.hudby/*' -not -path '*/.vercel/*' -not -path '*/dist/*' -not -path '*/build/*' -not -path '*/.next/*' -not -path '*/.cache/*' -not -path '*/.turbo/*' -print | sed 's#^\\./##' | sort | head -n 251"],
    cwd: SANDBOX_CWD,
    timeoutMs: 10000,
  });
  const pathOutput = await listing.stdout();
  const paths = String(pathOutput || "").split(/\r?\n/).map((path) => path.trim()).filter(Boolean);
  if (paths.length > 250) throw new Error("The workspace contains more than 250 source files.");

  const files = [];
  const preservedPaths = new Set<string>();
  let skippedFiles = 0;
  let totalBytes = 0;
  for (let index = 0; index < paths.length; index += 16) {
    const batch = paths.slice(index, index + 16);
    const results = await Promise.all(batch.map(async (path) => {
      if (path === ".env" || (path.startsWith(".env.") && path !== ".env.example")) {
        return { skipped: true, path, preserve: false };
      }
      let normalizedPath: string;
      try {
        normalizedPath = normalizeCodeProjectFiles([{ path, content: "" }])[0].path;
      } catch {
        return { skipped: true, path, preserve: false };
      }
      try {
        const raw = await sandbox.fs.readFile(SANDBOX_CWD + "/" + path);
        const content = new TextDecoder("utf-8", { fatal: true }).decode(raw);
        return { file: normalizeCodeProjectFiles([{ path: normalizedPath, content }])[0] };
      } catch {
        return { skipped: true, path: normalizedPath, preserve: true };
      }
    }));
    for (const result of results) {
      if (!result.file) {
        skippedFiles += 1;
        if (result.preserve && result.path) preservedPaths.add(result.path);
        continue;
      }
      totalBytes += new TextEncoder().encode(result.file.content).byteLength;
      if (totalBytes > 20 * 1024 * 1024) throw new Error("The workspace exceeds the 20 MB source limit.");
      files.push(result.file);
    }
  }

  const manifest = getWorkspaceManifest(files);
  const { data: existing, error: existingError } = await supabase
    .from("code_project_files")
    .select("id,path,content,revision")
    .eq("project_id", project.id)
    .eq("user_id", user.id);
  if (existingError) throw existingError;

  const existingRows = (existing || []) as ExistingCodeProjectFileRow[];
  const persistedManifest = getWorkspaceManifest(
    mergePreservedWorkspaceFiles(manifest, existingRows, preservedPaths),
  );
  const existingByPath = new Map<string, ExistingCodeProjectFileRow>(
    existingRows.map((row) => [row.path, row]),
  );
  const nextPaths = new Set(persistedManifest.map((file) => file.path));
  const changedRows = persistedManifest.filter((file) => existingByPath.get(file.path)?.content !== file.content)
    .map((file) => ({
      project_id: project.id,
      user_id: user.id,
      created_by_id: user.id,
      path: file.path,
      content: file.content,
      revision: Math.max(0, Number(existingByPath.get(file.path)?.revision) || 0) + 1,
      updated_date: new Date().toISOString(),
    }));

  if (changedRows.length) {
    const { error } = await supabase
      .from("code_project_files")
      .upsert(changedRows, { onConflict: "project_id,path" });
    if (error) throw error;
  }

  const staleIds = existingRows.filter((row) => !nextPaths.has(row.path)).map((row) => row.id);
  if (staleIds.length) {
    const { error } = await supabase
      .from("code_project_files")
      .delete()
      .eq("project_id", project.id)
      .eq("user_id", user.id)
      .in("id", staleIds);
    if (error) throw error;
  }

  const { error: projectError } = await supabase
    .from("code_projects")
    .update({ code_files: persistedManifest })
    .eq("id", project.id)
    .eq("created_by_id", user.id);
  if (projectError) throw projectError;

  const syncedPaths = persistedManifest.map((file) => file.path);
  await sandbox.writeFiles([
    { path: SANDBOX_CWD + "/.hudby/manifest.json", content: JSON.stringify(syncedPaths) },
    { path: SANDBOX_CWD + "/.hudby/source-hash", content: getWorkspaceHash(persistedManifest) },
  ]);
  return {
    savedFiles: persistedManifest.length,
    skippedFiles,
    preservedFiles: persistedManifest.length - manifest.length,
  };
}

function validateAgentCommand(command) {
  const value = String(command || "").trim();
  if (!value || value.length > MAX_COMMAND_LENGTH || /[\r\n;&|<>\x60$]/.test(value)) {
    throw new HttpError("Agent commands must be a single safe command without shell chaining or redirection.", 400);
  }
  const [binary, subcommand] = value.split(/\s+/, 2);
  const allowed = new Set(["npm", "npx", "pnpm", "yarn", "bun", "git", "ls", "find", "cat", "grep", "rg", "pwd", "node", "deno"]);
  if (!allowed.has(binary)) {
    throw new HttpError("That command is not available to the Code agent. Use package scripts or supported project inspection commands.", 400);
  }
  if (binary === "git" && !["status", "diff", "log", "show", "rev-parse"].includes(subcommand)) {
    throw new HttpError("The Code agent can inspect Git state but cannot modify or publish repository history.", 400);
  }
  if (binary === "node" && value.split(/\s+/).some((part) => part === "-e" || part === "--eval" || part === "-p" || part === "--print")) {
    throw new HttpError("Inline Node evaluation is not available to the Code agent.", 400);
  }
  return value;
}

async function runWorkspaceCommand(sandbox, command, timeoutMs = MAX_COMMAND_TIMEOUT_MS) {
  const result = await sandbox.runCommand({
    cmd: "bash",
    args: ["-lc", command],
    cwd: SANDBOX_CWD,
    timeoutMs,
  });
  return {
    exitCode: result.exitCode,
    stdout: String(await result.stdout()).slice(-MAX_LOG_LENGTH),
    stderr: String(await result.stderr()).slice(-MAX_LOG_LENGTH),
  };
}

export const maxDuration = 60;

export default async function handler(req, res) {
  if (req.method !== "POST") return response(res, 405, { error: "Method not allowed." });
  if (process.env.VERCEL !== "1") {
    return response(res, 503, { error: "The isolated runtime is available from a HUDBY Vercel deployment." });
  }

  let supabase;
  let user;
  let project;
  let sandboxName;
  let claimed = false;
  let sessionKnown = false;

  try {
    const body = typeof req.body === "string" ? JSON.parse(req.body) : (req.body || {});
    const action = String(body.action || "");
    const projectId = String(body.projectId || "");
    const command = action === "command" || action === "agent_command"
      ? String(body.command || "").trim()
      : "";
    if (!projectId || projectId.length > 128) return response(res, 400, { error: "A valid projectId is required." });
    if (action === "command" && (!command || command.length > MAX_COMMAND_LENGTH)) {
      return response(res, 400, { error: "Enter a terminal command under 2,000 characters." });
    }
    if (action === "agent_command") {
      try { validateAgentCommand(command); } catch (error) {
        return response(res, Number(error?.statusCode) || 400, { error: safeError(error) });
      }
    }
    if (!["start", "status", "logs", "sync", "command", "agent_command", "stop"].includes(action)) {
      return response(res, 400, { error: "Unsupported runtime action." });
    }

    ({ supabase, user } = await authenticate(req));
    project = await loadOwnedProject(supabase, user, projectId);
    sandboxName = getSandboxName(user.id, project.id);

    if (action === "stop") {
      const session = await readSession(supabase, project.id, user.id);
      if (!session) return response(res, 404, { error: "This project does not have a runtime session yet." });
      sessionKnown = true;
      try {
        const existingSandbox = await Sandbox.get({ name: sandboxName, resume: false });
        if (existingSandbox && existingSandbox.status !== "stopped" && existingSandbox.status !== "failed") {
          await existingSandbox.stop();
        }
      } catch (error) {
        if (!isMissingSandbox(error)) throw error;
      }
      const stopped = await updateSession(supabase, project.id, "stopped", null, null, null);
      return response(res, 200, { status: stopped.status, previewUrl: null });
    }

    let existingSession = null;
    if (action !== "start") {
      existingSession = await readSession(supabase, project.id, user.id);
      if (!existingSession) {
        if (action === "status" || action === "logs") {
          return response(res, 200, { status: "stopped", installStatus: null, previewUrl: null, logs: { install: "", dev: "" } });
        }
        return response(res, 404, { error: "This project does not have a runtime session yet." });
      }
      sessionKnown = true;
    }

    // Read-only status/log requests must not claim a new lease, stop another
    // project runtime, or reset the current session to "provisioning".
    if (action === "status" || action === "logs") {
      let existingSandbox;
      try {
        existingSandbox = await Sandbox.get({ name: sandboxName, resume: false });
      } catch (error) {
        if (!isMissingSandbox(error)) throw error;
      }
      if (!existingSandbox || existingSandbox.status === "stopped" || existingSandbox.status === "failed") {
        const stopped = await updateSession(supabase, project.id, "stopped", null, null, null);
        return response(res, 200, {
          status: stopped.status,
          installStatus: stopped.install_status,
          previewUrl: null,
          logs: { install: "", dev: "" },
        });
      }
      await maybeExtendSandboxTimeout(existingSandbox);
      const currentStatus = await getRuntimeStatus(existingSandbox);
      const updatedSession = await updateSession(
        supabase,
        project.id,
        currentStatus.status,
        currentStatus.installStatus,
        currentStatus.previewUrl,
        currentStatus.lastError,
      );
      return response(res, 200, {
        status: updatedSession.status,
        installStatus: updatedSession.install_status,
        previewUrl: updatedSession.preview_url,
        lastError: updatedSession.last_error,
        logs: action === "logs" ? currentStatus.logs : undefined,
      });
    }

    const files = await loadWorkspaceFiles(supabase, user, project);
    if (action === "start" && !files.length) {
      return response(res, 409, { error: "Build the project files before starting its preview runtime." });
    }
    if (action === "sync" && !files.length) {
      let existingSandbox;
      try {
        existingSandbox = await Sandbox.get({ name: sandboxName, resume: false });
      } catch (error) {
        if (!isMissingSandbox(error)) throw error;
      }
      if (existingSandbox && existingSandbox.status !== "stopped" && existingSandbox.status !== "failed") {
        await existingSandbox.stop();
      }
      const stopped = await updateSession(supabase, project.id, "stopped", null, null, null);
      return response(res, 200, {
        status: stopped.status,
        installStatus: null,
        previewUrl: null,
        lastError: null,
        logs: { install: "", dev: "" },
      });
    }

    await stopOtherOwnerSandboxes(supabase, user, project.id, sandboxName);
    await claimSession(supabase, project.id, sandboxName);
    claimed = true;

    const ownerTag = getSandboxOwnerTag(user.id);
    const sandbox = await getSandbox(sandboxName, ownerTag, project.source_settings || {});
    await maybeExtendSandboxTimeout(sandbox);
    if (action === "start" || action === "sync" || action === "command" || action === "agent_command") {
      await prepareSandbox(sandbox, files, getWorkspaceHash(files));
    }

    if (action === "command" || action === "agent_command") {
      const status = await getRuntimeStatus(sandbox);
      if (
        (action === "command" && status.status !== "running") ||
        (action === "agent_command" && ["installing", "provisioning"].includes(status.status))
      ) {
        await updateSession(supabase, project.id, status.status, status.installStatus, status.previewUrl, status.lastError);
        return response(res, 409, { error: "The workspace is still preparing for commands.", status: status.status, logs: status.logs });
      }
      const commandResult = await runWorkspaceCommand(
        sandbox,
        command,
        action === "agent_command" ? 35000 : MAX_COMMAND_TIMEOUT_MS,
      );
      const syncResult = await syncSandboxFilesToSupabase(sandbox, supabase, user, project);
      const nextStatus = await getRuntimeStatus(sandbox);
      await updateSession(supabase, project.id, nextStatus.status, nextStatus.installStatus, nextStatus.previewUrl, nextStatus.lastError);
      return response(res, 200, { ...commandResult, sync: syncResult, status: nextStatus.status, previewUrl: nextStatus.previewUrl });
    }

    const status = await getRuntimeStatus(sandbox);
    const session = await updateSession(supabase, project.id, status.status, status.installStatus, status.previewUrl, status.lastError);
    if (action === "logs") {
      return response(res, 200, { status: session.status, previewUrl: session.preview_url, logs: status.logs });
    }
    return response(res, 200, {
      status: session.status,
      installStatus: session.install_status,
      previewUrl: session.preview_url,
      lastError: session.last_error,
      logs: status.logs,
    });
  } catch (error) {
    const code = String(error?.code || "");
    const statusCode = Number(error?.statusCode) ||
      (code === "53300" || code === "23505" ? 409 :
        (code === "42501" ? 403 :
          (isMissingRuntimeSchema(error) ? 503 : 500)));
    const message = safeError(error);
    if ((claimed || sessionKnown) && supabase && project) {
      try {
        await updateSession(supabase, project.id, "error", "failed", null, message);
      } catch {
        // Preserve the original runtime error if session metadata cannot be updated.
      }
    }
    return response(res, statusCode, { error: message });
  }
}
