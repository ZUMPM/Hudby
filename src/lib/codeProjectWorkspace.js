const LEGACY_CODE_MODE = "code";

export function getProjectMode(project) {
  return project?.mode === LEGACY_CODE_MODE ? LEGACY_CODE_MODE : "builder";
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
