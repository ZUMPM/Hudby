import { supabase } from "@/lib/supabaseClient";

const sleep = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));

export async function requestCodeRuntime(projectId, action, extra = {}) {
  if (!projectId) throw new Error("A saved Code project is required.");
  const { data, error: sessionError } = await supabase.auth.getSession();
  if (sessionError) throw sessionError;
  const token = data?.session?.access_token;
  if (!token) throw new Error("Your session has expired. Sign in again to run the workspace command.");

  const response = await fetch("/api/code-runtime", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + token,
    },
    cache: "no-store",
    body: JSON.stringify({ action, projectId, ...extra }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw Object.assign(
      new Error(result.error || "The workspace runtime request failed."),
      { status: response.status, code: result.code },
    );
  }
  return result;
}

export async function runCodeAgentCommand(projectId, command) {
  const normalized = String(command || "").trim();
  if (!normalized || normalized.length > 2000) {
    throw new Error("The agent command must be between 1 and 2,000 characters.");
  }

  let status = await requestCodeRuntime(projectId, "status");
  if (status.status === "error") {
    try {
      await requestCodeRuntime(projectId, "stop");
    } catch {
      // Starting below performs the authoritative ownership and lease checks.
    }
    status = { status: "stopped" };
  }

  if (status.status !== "running" && status.status !== "provisioning" && status.status !== "installing") {
    status = await requestCodeRuntime(projectId, "start");
  }

  for (let attempt = 0; status.status !== "running" && attempt < 18; attempt++) {
    if (status.status === "error") {
      throw new Error(status.lastError || "The isolated workspace runtime failed to start.");
    }
    await sleep(attempt < 6 ? 1800 : 2600);
    status = await requestCodeRuntime(projectId, "status");
  }

  if (status.status !== "running") {
    throw new Error(status.lastError || "The isolated workspace runtime is still preparing. Retry the command after the preview is ready.");
  }

  return await requestCodeRuntime(projectId, "agent_command", { command: normalized });
}
