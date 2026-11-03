import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") || "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

function safePath(input: unknown): string {
  const path = String(input || "").trim().replace(/\\/g, "/").replace(/^\/+/, "");
  if (!path || path.length > 500 || path.includes("..") || /[\u0000-\u001f]/.test(path)) return "";
  const parts = path.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) return "";
  if (parts.some((part) => [".git", "node_modules", "dist", "build", ".next", ".vercel", ".turbo", "coverage"].includes(part.toLowerCase()))) return "";
  if (/^\.env(?:$|\.)/i.test(path) || /\.(?:pem|key|p12|pfx|keystore)$/i.test(path)) return "";
  return path;
}

function isSafeTokenEndpoint(value: unknown): value is string {
  try {
    const url = new URL(String(value || ""));
    const host = url.hostname.toLowerCase();
    if (url.protocol !== "https:") return false;
    if (/^(\d{1,3}\.){3}\d{1,3}$/.test(host) || host.includes(":") || /^\d+$/.test(host)) return false;
    if (["localhost", "127.0.0.1", "0.0.0.0", "metadata.google.internal"].includes(host)) return false;
    if (host.endsWith(".local") || host.endsWith(".internal") || host.endsWith(".localhost")) return false;
    if (host.startsWith("10.") || host.startsWith("192.168.") || /^172\.(1[6-9]|2\d|3[01])\./.test(host)) return false;
    return true;
  } catch {
    return false;
  }
}

async function refreshOAuthToken(metadata: any, refreshToken: string, clientId: string, clientSecret?: string) {
  if (!isSafeTokenEndpoint(metadata?.token_endpoint)) throw new Error("The GitHub token refresh endpoint is invalid. Reconnect GitHub.");
  const method = metadata?._client?.token_endpoint_auth_method || (clientSecret ? "client_secret_post" : "none");
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
    Accept: "application/json",
  };
  const body = new URLSearchParams({
    grant_type: "refresh_token",
    refresh_token: refreshToken,
  });
  if (metadata?._client?.resource) body.set("resource", String(metadata._client.resource));
  if (method === "client_secret_basic" && clientSecret) {
    headers.Authorization = "Basic " + btoa(encodeURIComponent(clientId) + ":" + encodeURIComponent(clientSecret));
  } else {
    body.set("client_id", clientId);
    if (clientSecret && method !== "none") body.set("client_secret", clientSecret);
  }
  const response = await fetch(metadata.token_endpoint, {
    method: "POST",
    headers,
    body,
    signal: AbortSignal.timeout(15000),
  });
  const raw = await response.text();
  let data: any = {};
  try {
    data = JSON.parse(raw);
  } catch {
    data = Object.fromEntries(new URLSearchParams(raw));
  }
  if (!response.ok || data.error || !data.access_token) {
    throw new Error(data.error_description || data.error || "GitHub token refresh failed");
  }
  return data;
}

async function githubToken(userId: string, project: any): Promise<string> {
  let query = admin
    .from("connector_connections")
    .select("id, provider_id, provider_name, status, user_id")
    .eq("user_id", userId)
    .eq("provider_id", "github")
    .eq("status", "connected")
    .order("created_date", { ascending: false })
    .limit(10);
  if (project.github_connection_id) query = query.eq("id", project.github_connection_id);
  let { data: connections, error } = await query;
  if (error) throw new Error("Could not load the connected GitHub account.");
  if (!connections?.length && project.github_connection_id) {
    const fallback = await admin
      .from("connector_connections")
      .select("id, provider_id, provider_name, status, user_id")
      .eq("user_id", userId)
      .eq("provider_id", "github")
      .eq("status", "connected")
      .order("created_date", { ascending: false })
      .limit(10);
    connections = fallback.data || [];
  }
  const connection = connections?.[0];
  if (!connection) throw new Error("Connect GitHub to browse and edit this project.");

  const credentialResult = await admin
    .from("connector_credentialses")
    .select("id, access_token, refresh_token, token_expires_at, auth_metadata, client_id, client_secret, auth_header")
    .eq("connection_id", connection.id)
    .limit(1)
    .maybeSingle();
  if (credentialResult.error || !credentialResult.data) throw new Error("GitHub credentials are unavailable. Reconnect GitHub.");
  let credential = credentialResult.data;

  if (
    credential.token_expires_at &&
    credential.refresh_token &&
    new Date(credential.token_expires_at).getTime() - Date.now() < 5 * 60 * 1000
  ) {
    try {
      const refreshed = await refreshOAuthToken(
        credential.auth_metadata || {},
        credential.refresh_token,
        credential.client_id || "",
        credential.client_secret || undefined,
      );
      const patch = {
        access_token: refreshed.access_token,
        refresh_token: refreshed.refresh_token || credential.refresh_token,
        token_expires_at: refreshed.expires_in
          ? new Date(Date.now() + Number(refreshed.expires_in) * 1000).toISOString()
          : null,
      };
      await admin.from("connector_credentialses").update(patch).eq("id", credential.id);
      credential = { ...credential, ...patch };
    } catch (error) {
      console.warn("[codeFileManager] GitHub token refresh failed:", error);
    }
  }

  const token = credential.access_token || String(credential.auth_header || "").replace(/^Bearer\s+/i, "");
  if (!token) throw new Error("GitHub credentials are missing. Reconnect GitHub.");
  return token;
}

async function githubRequest(token: string, path: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers || {});
  headers.set("Authorization", "Bearer " + token);
  headers.set("Accept", "application/vnd.github+json");
  headers.set("X-GitHub-Api-Version", "2022-11-28");
  headers.set("User-Agent", "Hudby-App-Builder");
  if (init.body) headers.set("Content-Type", "application/json");
  const response = await fetch("https://api.github.com" + path, {
    ...init,
    headers,
    signal: init.signal || AbortSignal.timeout(30000),
  });
  const raw = await response.text();
  let data: any = {};
  try {
    data = raw ? JSON.parse(raw) : {};
  } catch {
    data = { message: raw.slice(0, 500) };
  }
  if (!response.ok) {
    const error: any = new Error(data.message || "GitHub request failed.");
    error.status = response.status;
    throw error;
  }
  return data;
}

function repoPath(project: any): string {
  const repo = String(project.repo_full_name || "");
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo)) {
    throw new Error("This project does not have a valid GitHub repository.");
  }
  return repo;
}

function encodedPath(path: string): string {
  return path.split("/").map(encodeURIComponent).join("/");
}

function decodeGithubText(value: string): string {
  const binary = atob(String(value || "").replace(/\s/g, ""));
  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
}

function safeGitHubError(error: any): { message: string; status: number; code: string } {
  const status = Number(error?.status || 0);
  if (status === 401) return { message: "GitHub authorization expired. Reconnect GitHub and try again.", status: 401, code: "github_reconnect" };
  if (status === 403 && /rate limit/i.test(String(error?.message || ""))) return { message: "GitHub rate limit reached. Wait a moment and retry.", status: 429, code: "github_rate_limit" };
  if (status === 404) return { message: "The repository or file could not be found, or GitHub no longer grants access.", status: 404, code: "github_not_found" };
  if (status === 409 || status === 422) return { message: "The GitHub branch changed while you were editing. Refresh the file list and retry so no newer work is overwritten.", status: 409, code: "github_conflict" };
  return { message: String(error?.message || "GitHub request failed.").slice(0, 500), status: status >= 400 && status < 600 ? status : 500, code: "github_error" };
}

async function loadProject(projectId: string, userId: string) {
  if (!projectId) throw new Error("A project is required.");
  const { data: project, error } = await admin
    .from("code_projects")
    .select("*")
    .eq("id", projectId)
    .eq("created_by_id", userId)
    .maybeSingle();
  if (error || !project) {
    const notFound: any = new Error("Project not found or you do not have access.");
    notFound.status = 404;
    throw notFound;
  }
  if (!project.repo_full_name) throw new Error("Create the GitHub repository before opening its files.");
  return project;
}

async function branchHead(token: string, repo: string, branch: string) {
  const result = await githubRequest(token, "/repos/" + repo + "/git/ref/heads/" + encodeURIComponent(branch));
  return String(result?.object?.sha || "");
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  try {
    const authorization = req.headers.get("Authorization") || "";
    if (!authorization) return json({ error: "Unauthorized." }, 401);
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: authData, error: authError } = await userClient.auth.getUser();
    const user = authData?.user;
    if (authError || !user) return json({ error: "Unauthorized." }, 401);

    const body = await req.json();
    const action = String(body?.action || "");
    const project = await loadProject(String(body?.project_id || ""), user.id);
    const repo = repoPath(project);
    const branch = String(project.branch || "main");
    const token = await githubToken(user.id, project);

    if (action === "list_files") {
      const headSha = await branchHead(token, repo, branch);
      if (!headSha) return json({ error: "Could not read the GitHub branch head." }, 502);
      const commitAtHead = await githubRequest(token, "/repos/" + repo + "/git/commits/" + headSha);
      const treeSha = String(commitAtHead?.tree?.sha || "");
      if (!treeSha) return json({ error: "Could not read the current GitHub tree." }, 502);
      const tree = await githubRequest(token, "/repos/" + repo + "/git/trees/" + treeSha + "?recursive=1");
      const files = (tree.tree || [])
        .filter((entry: any) => entry.type === "blob" && safePath(entry.path))
        .slice(0, 1500)
        .map((entry: any) => ({
          path: entry.path,
          sha: entry.sha,
          size: Number(entry.size || 0),
        }));
      return json({
        files,
        branch,
        branch_head_sha: headSha,
        truncated: Boolean(tree.truncated || (tree.tree || []).length > 1500),
      });
    }

    if (action === "read_file") {
      const path = safePath(body?.path);
      if (!path) return json({ error: "This file path is not available in the editor." }, 400);
      const headSha = await branchHead(token, repo, branch);
      const file = await githubRequest(
        token,
        "/repos/" + repo + "/contents/" + encodedPath(path) + "?ref=" + encodeURIComponent(branch),
      );
      if (file.type !== "file" || Number(file.size || 0) > 1000000 || file.encoding !== "base64") {
        return json({ error: "This file is too large or is not a supported text file." }, 413);
      }
      let content = "";
      try {
        content = decodeGithubText(file.content);
      } catch {
        return json({ error: "This file is binary or is not valid UTF-8 text." }, 415);
      }
      if (content.includes("\u0000")) return json({ error: "Binary files cannot be opened in the code editor." }, 415);
      return json({
        file: {
          path,
          content,
          sha: file.sha,
          size: Number(file.size || 0),
          branch,
          branch_head_sha: headSha,
        },
      });
    }

    if (action === "save_files") {
      const files = Array.isArray(body?.files) ? body.files : [];
      if (!files.length || files.length > 25) return json({ error: "Save between 1 and 25 changed files at a time." }, 400);
      const seen = new Set<string>();
      const normalized = files.map((item: any) => {
        const path = safePath(item?.path);
        if (!path || seen.has(path)) throw new Error("A file path is invalid or duplicated.");
        seen.add(path);
        const operation = String(item?.action || (item?.sha ? "modify" : "create"));
        if (!["create", "modify", "delete"].includes(operation)) throw new Error("Unsupported file operation.");
        const content = operation === "delete" ? "" : String(item?.content ?? "");
        if (new TextEncoder().encode(content).length > 500000) throw new Error(path + " is too large to save from the editor.");
        if (content.includes("\u0000")) throw new Error(path + " contains binary data and cannot be saved as text.");
        return { path, sha: item?.sha || null, action: operation, content };
      });

      const headSha = await branchHead(token, repo, branch);
      if (!headSha) return json({ error: "Could not read the GitHub branch head." }, 502);
      if (body?.branch_head_sha && String(body.branch_head_sha) !== headSha) {
        return json({ error: "The GitHub repository changed since these files were loaded. Refresh the file list before saving.", code: "github_conflict" }, 409);
      }

      const commitInfo = await githubRequest(token, "/repos/" + repo + "/git/commits/" + headSha);
      const baseTreeSha = String(commitInfo?.tree?.sha || "");
      if (!baseTreeSha) return json({ error: "Could not read the current GitHub tree." }, 502);

      for (const file of normalized) {
        let current: any = null;
        try {
          current = await githubRequest(token, "/repos/" + repo + "/contents/" + encodedPath(file.path) + "?ref=" + encodeURIComponent(branch));
        } catch (error: any) {
          if (Number(error?.status) !== 404) throw error;
        }
        if (file.sha && current?.sha !== file.sha) {
          return json({ error: file.path + " changed in GitHub since it was opened. Reload it before saving.", code: "github_conflict" }, 409);
        }
        if (!file.sha && current?.sha) {
          return json({ error: file.path + " already exists in GitHub. Refresh the file list before saving.", code: "github_conflict" }, 409);
        }
        if (file.action === "modify" && !current?.sha) {
          return json({ error: file.path + " no longer exists in GitHub. Refresh the file list before saving.", code: "github_conflict" }, 409);
        }
      }

      const taskId = crypto.randomUUID().replace(/-/g, "");
      const taskFiles = normalized.map((file) => ({
        path: file.path,
        action: file.action,
        summary: "Edited in the Hudby App Builder workspace",
      }));
      const taskRow = {
        id: taskId,
        user_id: user.id,
        project_id: project.id,
        request: ("Manual editor save: " + normalized.map((file) => file.path).join(", ")).slice(0, 2000),
        request_id: "editor-" + taskId,
        type: "modify",
        status: "implementing",
        repair_attempts: 0,
        plan: {
          summary: "Saved " + normalized.length + " file" + (normalized.length === 1 ? "" : "s") + " from the code editor",
          impacted_files: taskFiles,
        },
        changes: taskFiles.map((file) => ({ ...file, status: "pending" })),
        checks: [],
        active_connectors: Array.isArray(project.active_connectors) ? project.active_connectors : [],
        approved_connectors: [],
        generated_files: [],
      };
      const taskInsert = await admin.from("code_tasks").insert(taskRow);
      if (taskInsert.error) throw new Error("Could not create the editor save checkpoint: " + taskInsert.error.message);

      try {
        const treeEntries: any[] = [];
        const savedFiles: any[] = [];
        for (const file of normalized) {
          if (file.action === "delete") {
            treeEntries.push({ path: file.path, mode: "100644", type: "blob", sha: null });
            savedFiles.push({ path: file.path, action: file.action, sha: null });
          } else {
            const blob = await githubRequest(token, "/repos/" + repo + "/git/blobs", {
              method: "POST",
              body: JSON.stringify({ content: file.content, encoding: "utf-8" }),
            });
            treeEntries.push({ path: file.path, mode: "100644", type: "blob", sha: blob.sha });
            savedFiles.push({ path: file.path, action: file.action, sha: blob.sha });
          }
        }

        const newTree = await githubRequest(token, "/repos/" + repo + "/git/trees", {
          method: "POST",
          body: JSON.stringify({ base_tree: baseTreeSha, tree: treeEntries }),
        });
        const commitMessage = "Edit via Hudby App Builder (" + normalized.length + " file" + (normalized.length === 1 ? "" : "s") + ") [hudby-editor:" + taskId + "]";
        const commit = await githubRequest(token, "/repos/" + repo + "/git/commits", {
          method: "POST",
          body: JSON.stringify({ message: commitMessage, tree: newTree.sha, parents: [headSha] }),
        });

        const latestHead = await branchHead(token, repo, branch);
        if (latestHead !== headSha) {
          const conflict: any = new Error("The GitHub branch changed while saving. No new commit was pushed; refresh and retry.");
          conflict.status = 409;
          throw conflict;
        }

        await githubRequest(token, "/repos/" + repo + "/git/refs/heads/" + encodeURIComponent(branch), {
          method: "PATCH",
          body: JSON.stringify({ sha: commit.sha, force: false }),
        });

        const linked = Boolean(project.netlify_linked && project.site_id);
        const changes = normalized.map((file) => ({
          path: file.path,
          action: file.action,
          summary: "Edited in the Hudby App Builder workspace",
          status: "pushed",
        }));
        const merged = new Map((Array.isArray(project.files) ? project.files : []).map((file: any) => [file.path, file]));
        for (const file of normalized) {
          if (file.action === "delete") merged.delete(file.path);
          else merged.set(file.path, { ...(merged.get(file.path) || {}), path: file.path, status: "pushed" });
        }

        const taskUpdate = await admin.from("code_tasks").update({
          status: linked ? "deploying" : "completed",
          commit_sha: commit.sha,
          deploy_status: linked ? "building" : "saved",
          changes,
          checks: [{ name: "GitHub save", status: "pass", output: "Committed " + normalized.length + " file" + (normalized.length === 1 ? "" : "s") + " to " + branch + "." }],
        }).eq("id", taskId).eq("user_id", user.id);
        if (taskUpdate.error) console.error("[codeFileManager] task update failed:", taskUpdate.error.message);

        const projectUpdate = await admin.from("code_projects").update({
          files: [...merged.values()],
          last_commit_sha: commit.sha,
          current_task_id: taskId,
          status: linked ? "deploying" : "repo_created",
          deploy_status: linked ? "building" : null,
          error_message: null,
        }).eq("id", project.id).eq("created_by_id", user.id);
        if (projectUpdate.error) console.error("[codeFileManager] project update failed:", projectUpdate.error.message);

        return json({
          saved: true,
          task_id: taskId,
          commit_sha: commit.sha,
          branch_head_sha: commit.sha,
          branch,
          deploy_started: linked,
          files: savedFiles,
        });
      } catch (error) {
        await admin.from("code_tasks").update({
          status: "error",
          error: String(error?.message || "GitHub save failed").slice(0, 1000),
          changes: taskFiles.map((file) => ({ ...file, status: "error" })),
        }).eq("id", taskId).eq("user_id", user.id);
        throw error;
      }
    }

    return json({ error: "Unsupported file manager action." }, 400);
  } catch (error: any) {
    const safe = safeGitHubError(error);
    return json({ error: safe.message, code: safe.code }, safe.status);
  }
});
