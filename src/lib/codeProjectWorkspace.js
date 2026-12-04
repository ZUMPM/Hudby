// Legacy records retain their stored mode for compatibility, but all projects
// now open through the same App Builder workspace and agent runtime.
const LEGACY_CODE_MODE = "code";

export function getProjectMode(_project) {
  return "builder";
}

export function isLocalWorkspaceProject(project) {
  return Boolean(project && (
    !project.repo_full_name ||
    project.hosting_provider === "local" ||
    project.source_settings?.__execution_mode === "local"
  ));
}

export function getLocalWorkspaceGenerationPause(project, busy = false) {
  if (busy || !isLocalWorkspaceProject(project)) return "";
  const status = String(project?.status || "").toLowerCase();
  if (status !== "generating" && status !== "error") return "";
  return String(project?.error_message || "").trim() ||
    "The previous build did not finish. Your saved files are available; select Continue in chat to complete the remaining work.";
}

export function sortCodeProjects(projects) {
  return (Array.isArray(projects) ? projects : [])
    .filter((project) => project && project.id)
    .slice()
    .sort((left, right) => {
      const leftDate = Date.parse(left.updated_date || left.created_date || "") || 0;
      const rightDate = Date.parse(right.updated_date || right.created_date || "") || 0;
      return rightDate - leftDate;
    });
}

export function getProjectStatus(project) {
  const status = String(project?.status || "").toLowerCase();
  const deployment = String(project?.deploy_status || "").toLowerCase();

  if (status === "error" || deployment === "failed") {
    return { label: "Deployment failed", tone: "danger" };
  }
  if (deployment === "building" || ["planning", "generating", "deploying"].includes(status)) {
    return { label: "Building", tone: "accent" };
  }
  if (project?.deployment_url && (deployment === "published" || status === "deployed")) {
    return { label: "Live", tone: "success" };
  }
  if (project?.repo_full_name) {
    return { label: "GitHub connected", tone: "neutral" };
  }
  if (project?.site_id || project?.netlify_linked || project?.cloudflare_project_id) {
    return { label: "Hosting connected", tone: "neutral" };
  }
  return { label: "Local workspace", tone: "neutral" };
}

function projectIdentity(project) {
  const owner = String(project?.created_by_id || project?.user_id || "").trim();
  const repository = String(project?.repo_full_name || "").trim().toLowerCase();
  if (!owner || !repository) return null;
  const branch = String(project?.branch || "main").trim().toLowerCase();
  const provider = String(project?.hosting_provider || "none").trim().toLowerCase();
  return [owner, repository, branch, provider].join(":");
}

export function isSameProjectIdentity(left, right) {
  const leftIdentity = projectIdentity(left);
  const rightIdentity = projectIdentity(right);
  return Boolean(leftIdentity && rightIdentity && leftIdentity === rightIdentity);
}

// Update one legacy view of the project collection without creating a second
// source of truth. The mode value is compatibility metadata only; IDs remain
// the canonical identity for records owned by the authenticated account.
export function updateProjectCollection(projects, mode, update) {
  const targetMode = mode === LEGACY_CODE_MODE ? LEGACY_CODE_MODE : "builder";
  const current = Array.isArray(projects) ? projects : [];
  const matching = current.filter((project) => getProjectMode(project) === targetMode);
  const retained = current.filter((project) => getProjectMode(project) !== targetMode);
  const nextMatching = typeof update === "function" ? update(matching) : update;
  const byId = new Map();

  [...retained, ...(Array.isArray(nextMatching) ? nextMatching : [])].forEach((project) => {
    if (project?.id) byId.set(project.id, project);
  });

  return sortCodeProjects([...byId.values()]);
}
