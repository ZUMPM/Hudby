import assert from "node:assert/strict";
import test from "node:test";
import {
  getProjectMode,
  getProjectStatus,
  getLocalWorkspaceGenerationPause,
  isLocalWorkspaceProject,
  isSameProjectIdentity,
  sortCodeProjects,
  updateProjectCollection,
} from "./codeProjectWorkspace.js";

test("legacy projects retain their stored metadata but use the unified builder workspace", () => {
  const legacy = { mode: "code" };
  assert.equal(getProjectMode(legacy), "builder");
  assert.equal(legacy.mode, "code");
  assert.equal(getProjectMode({ mode: "builder" }), "builder");
  assert.equal(getProjectMode({}), "builder");
  assert.equal(getProjectMode({ mode: "future-mode" }), "builder");
});

test("local workspaces do not require GitHub or hosting connections", () => {
  assert.equal(isLocalWorkspaceProject(null), false);
  assert.equal(isLocalWorkspaceProject({ mode: "builder" }), true);
  assert.equal(isLocalWorkspaceProject({ hosting_provider: "local", repo_full_name: null }), true);
  assert.equal(isLocalWorkspaceProject({ repo_full_name: "owner/repo", hosting_provider: "cloudflare" }), false);
});

test("incomplete local generation pauses preview until the task resumes", () => {
  const paused = { hosting_provider: "local", status: "generating", error_message: "Not enough credits." };
  assert.equal(getLocalWorkspaceGenerationPause(paused), "Not enough credits.");
  assert.equal(getLocalWorkspaceGenerationPause(paused, true), "");
  assert.equal(getLocalWorkspaceGenerationPause({ ...paused, status: "idle" }), "");
  assert.equal(getLocalWorkspaceGenerationPause({ ...paused, hosting_provider: "cloudflare", repo_full_name: "owner/repo" }), "");
  assert.match(getLocalWorkspaceGenerationPause({ ...paused, status: "error", error_message: "" }), /previous build did not finish/i);
});

test("projects are sorted by most recently updated without mutating the input", () => {
  const older = { id: "older", updated_date: "2026-01-01T00:00:00Z" };
  const newer = { id: "newer", updated_date: "2026-02-01T00:00:00Z" };
  const input = [older, null, newer];
  const sorted = sortCodeProjects(input);
  assert.deepEqual(sorted.map((project) => project.id), ["newer", "older"]);
  assert.equal(input[0], older);
});

test("project status prioritizes deployment failure and active work", () => {
  assert.equal(getProjectStatus({ status: "error" }).label, "Deployment failed");
  assert.equal(getProjectStatus({ deploy_status: "failed" }).tone, "danger");
  assert.equal(getProjectStatus({ status: "generating" }).label, "Building");
  assert.equal(getProjectStatus({ deploy_status: "building" }).label, "Building");
});

test("project status distinguishes live, connected and local workspaces", () => {
  assert.equal(getProjectStatus({ status: "deployed", deploy_status: "published", deployment_url: "https://example.com" }).label, "Live");
  assert.equal(getProjectStatus({ repo_full_name: "owner/repo" }).label, "GitHub connected");
  assert.equal(getProjectStatus({ site_id: "site-123" }).label, "Hosting connected");
  assert.equal(getProjectStatus({ mode: "code", code_files: [] }).label, "Local workspace");
});

test("repository identity includes owner, branch and hosting provider", () => {
  const base = { created_by_id: "user-a", repo_full_name: "Owner/Repo", branch: "main", hosting_provider: "cloudflare" };
  assert.equal(isSameProjectIdentity(base, { ...base, repo_full_name: "owner/repo" }), true);
  assert.equal(isSameProjectIdentity(base, { ...base, created_by_id: "user-b" }), false);
  assert.equal(isSameProjectIdentity(base, { ...base, branch: "develop" }), false);
  assert.equal(isSameProjectIdentity(base, { ...base, hosting_provider: "netlify" }), false);
  assert.equal(isSameProjectIdentity(base, { repo_full_name: "owner/repo" }), false);
});

test("project collection updates preserve the other legacy view and deduplicate by project ID", () => {
  const builder = { id: "builder-1", mode: "builder", title: "Builder" };
  const code = { id: "code-1", mode: "code", title: "Code" };
  const current = [builder, code];

  const updated = updateProjectCollection(current, "code", (items) => [
    ...items.map((item) => ({ ...item, title: "Updated code" })),
    { ...code, title: "Duplicate stale record" },
  ]);

  assert.equal(updated.length, 2);
  assert.equal(updated.find((item) => item.id === "builder-1").title, "Builder");
  assert.equal(updated.find((item) => item.id === "code-1").title, "Duplicate stale record");
});

test("project collection supports deleting a mode-specific project without affecting other projects", () => {
  const builder = { id: "builder-1", mode: "builder" };
  const code = { id: "code-1", mode: "code" };

  const updated = updateProjectCollection([builder, code], "builder", (items) =>
    items.filter((item) => item.id !== "builder-1")
  );

  assert.deepEqual(updated.map((item) => item.id), ["code-1"]);
});
