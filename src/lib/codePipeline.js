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