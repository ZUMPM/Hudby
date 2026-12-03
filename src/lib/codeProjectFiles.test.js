import assert from "node:assert/strict";
import test from "node:test";
import {
  isMissingCodeProjectFilesTable,
  loadCodeProjectFiles,
  mergeCodeProjectCheckpointFiles,
  normalizeCodeProjectFiles,
  saveCodeProjectFiles,
} from "./codeProjectFiles.js";

function createEntities(initialRows = []) {
  let rows = initialRows.map((row) => ({ ...row }));
  let nextId = rows.length + 1;
  const CodeProjectFile = {
    async filter({ project_id }) {
      return { items: rows.filter((row) => row.project_id === project_id).map((row) => ({ ...row })) };
    },
    async create(value) {
      const row = { id: `file-${nextId++}`, ...value };
      rows.push(row);
      return row;
    },
    async update(id, patch) {
      rows = rows.map((row) => row.id === id ? { ...row, ...patch } : row);
      return rows.find((row) => row.id === id);
    },
    async delete(id) {
      rows = rows.filter((row) => row.id !== id);
    },
  };
  return { entities: { CodeProjectFile }, rows: () => rows.map((row) => ({ ...row })) };
}

const project = { id: "project-a", created_by_id: "user-a" };

test("merges a new AI checkpoint without dropping existing workspace files", () => {
  assert.deepEqual(mergeCodeProjectCheckpointFiles(
    [
      { path: "src/App.tsx", content: "old app" },
      { path: "src/main.tsx", content: "entry" },
      { path: "README.md", content: "keep me" },
    ],
    [{ path: "src/App.tsx", content: "new app" }, { path: "src/components/Kpi.tsx", content: "new component" }],
  ), [
    { path: "README.md", content: "keep me" },
    { path: "src/App.tsx", content: "new app" },
    { path: "src/components/Kpi.tsx", content: "new component" },
    { path: "src/main.tsx", content: "entry" },
  ]);
});

test("normalizes files and rejects traversal, reserved paths, secrets and oversized content", () => {
  assert.deepEqual(normalizeCodeProjectFiles([{ path: "src/App.tsx", content: "export default 1;" }]), [
    { path: "src/App.tsx", content: "export default 1;" },
  ]);
  assert.doesNotThrow(() => normalizeCodeProjectFiles([{ path: ".env.example", content: "VITE_API_URL=" }]));
  for (const path of ["", "../escape.ts", "/absolute.ts", "src\\escape.ts", ".env", ".env.local", ".ENV.local", "keys/server.pem", ".git/config", ".GIT/config", "node_modules/pkg/index.js", "NODE_MODULES/pkg/index.js", "src/bad\\nname.ts", "dist/index.js", ".hudby/start-runtime.sh", ".vercel/project.json", ".cache/temp/file", ".turbo/cache", "./src/App.tsx", "src//App.tsx", "src/", "src/bad\nname.ts", ".npmrc", ".yarnrc.yml", "auth.json", ".dockerconfigjson"]) {
    assert.throws(() => normalizeCodeProjectFiles([{ path, content: "" }]));
  }
  assert.throws(() => normalizeCodeProjectFiles([{ path: "src/large.ts", content: "x".repeat(2 * 1024 * 1024 + 1) }]));
  assert.throws(() => normalizeCodeProjectFiles([
    { path: "src/App.tsx", content: "a" },
    { path: "src/App.tsx", content: "b" },
  ]), /duplicate path/);
});

test("loads canonical rows and sorts paths without leaking another project", async () => {
  const { entities } = createEntities([
    { id: "b", project_id: "project-a", path: "src/Z.ts", content: "z", revision: 1 },
    { id: "c", project_id: "project-b", path: "private.ts", content: "private", revision: 1 },
    { id: "a", project_id: "project-a", path: "src/A.ts", content: "a", revision: 1 },
  ]);
  assert.deepEqual(await loadCodeProjectFiles(entities, project, []), [
    { path: "src/A.ts", content: "a" },
    { path: "src/Z.ts", content: "z" },
  ]);
});

test("backfills legacy JSONB files when canonical rows do not yet exist", async () => {
  const { entities, rows } = createEntities();
  const legacy = [{ path: "src/App.tsx", content: "legacy source" }];
  assert.deepEqual(await loadCodeProjectFiles(entities, project, legacy), legacy);
  assert.deepEqual(rows().map(({ project_id, user_id, created_by_id, path, content }) => ({
    project_id, user_id, created_by_id, path, content,
  })), [{
    project_id: "project-a",
    user_id: "user-a",
    created_by_id: "user-a",
    path: "src/App.tsx",
    content: "legacy source",
  }]);
});

test("saves changed files, increments revisions, creates new files and removes deleted paths", async () => {
  const { entities, rows } = createEntities([
    { id: "existing", project_id: "project-a", path: "src/App.tsx", content: "old", revision: 2 },
    { id: "deleted", project_id: "project-a", path: "src/Old.tsx", content: "old", revision: 1 },
  ]);
  const result = await saveCodeProjectFiles(entities, project, [
    { path: "src/App.tsx", content: "new" },
    { path: "src/New.tsx", content: "created" },
  ]);
  assert.deepEqual(result, { stored: true, count: 2 });
  assert.deepEqual(rows().map(({ path, content, revision }) => ({ path, content, revision })).sort((a, b) => a.path.localeCompare(b.path)), [
    { path: "src/App.tsx", content: "new", revision: 3 },
    { path: "src/New.tsx", content: "created", revision: 1 },
  ]);
});

test("falls back only when the canonical table is not deployed yet", async () => {
  const missing = Object.assign(new Error("Could not find the table 'public.code_project_files' in the schema cache"), { code: "PGRST205" });
  assert.equal(isMissingCodeProjectFilesTable(missing), true);
  const entities = { CodeProjectFile: { filter: async () => { throw missing; } } };
  const fallback = [{ path: "index.html", content: "legacy" }];
  assert.deepEqual(await loadCodeProjectFiles(entities, project, fallback), fallback);
  assert.deepEqual(await saveCodeProjectFiles(entities, project, fallback), { stored: false, legacyOnly: true });
});

test("does not downgrade unrelated authorization or database failures to legacy mode", async () => {
  const denied = Object.assign(new Error("new row violates row-level security policy"), { code: "42501" });
  const entities = { CodeProjectFile: { filter: async () => { throw denied; } } };
  await assert.rejects(loadCodeProjectFiles(entities, project, []), /row-level security/);
  await assert.rejects(saveCodeProjectFiles(entities, project, []), /row-level security/);
});
