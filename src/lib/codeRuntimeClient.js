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
  if (status.status === "stopped" || !status.status) {
    status = await requestCodeRuntime(projectId, "start");
  }

  for (let attempt = 0; ["provisioning", "installing"].includes(status.status) && attempt < 18; attempt++) {
    await sleep(attempt < 6 ? 1800 : 2600);
    status = await requestCodeRuntime(projectId, "status");
  }

  if (["provisioning", "installing"].includes(status.status)) {
    throw new Error(status.lastError || "The isolated workspace runtime is still installing dependencies. Retry the command shortly.");
  }

  // A broken preview server must not prevent the agent from running npm build/test
  // inside the sandbox. The API route permits agent commands in error/stopped states,
  // but continues to block the user's interactive terminal until the preview is ready.
  return await requestCodeRuntime(projectId, "agent_command", { command: normalized });
}
