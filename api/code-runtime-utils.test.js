import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import test from "node:test";

const require = createRequire(import.meta.url);
import {
  buildRuntimeScripts,
  validateAgentCommand,
  getRuntimeAllowedDomains,
  getSandboxName,
  isMfaStepUpRequired,
  mergePreservedWorkspaceFiles,
  getSandboxOwnerTag,
  getStaleWorkspacePaths,
  getWorkspaceManifest,
  normalizeAllowedDomain,
  RUNTIME_DEFAULT_ALLOWED_DOMAINS,
} from "./code-runtime-utils.js";

test("sandbox identities are deterministic and scoped to owner and project", () => {
  const first = getSandboxName("user-a", "project-a");
  assert.match(first, /^hudby-[0-9a-f]{24}$/);
  assert.equal(first, getSandboxName("user-a", "project-a"));
  assert.notEqual(first, getSandboxName("user-b", "project-a"));
  assert.notEqual(first, getSandboxName("user-a", "project-b"));
  assert.throws(() => getSandboxName("", "project-a"));
  assert.match(getSandboxOwnerTag("user-a"), /^[0-9a-f]{24}$/);
  assert.equal(getSandboxOwnerTag("user-a"), getSandboxOwnerTag("user-a"));
  assert.notEqual(getSandboxOwnerTag("user-a"), getSandboxOwnerTag("user-b"));
});

test("network allowlists accept valid domains and reject broad or private destinations", () => {
  assert.equal(normalizeAllowedDomain("*.api.example.com"), "*.api.example.com");
  for (const value of ["*", "*.com", "localhost", "service.local", "metadata.google.internal", "127.0.0.1", "http://example.com", "example.com:443", "bad host"]) {
    assert.equal(normalizeAllowedDomain(value), null, value);
  }
  const domains = getRuntimeAllowedDomains({ __hudby_runtime_allowed_domains: ["api.example.com", "*.api.example.com", "localhost", "api.example.com"] });
  assert.deepEqual(domains.slice(0, RUNTIME_DEFAULT_ALLOWED_DOMAINS.length), RUNTIME_DEFAULT_ALLOWED_DOMAINS);
  assert.equal(domains.filter((domain) => domain === "api.example.com").length, 1);
  assert.equal(domains.includes("localhost"), false);
});

test("runtime sync preserves prior content for files it cannot read while allowing explicit deletions", () => {
  const merged = mergePreservedWorkspaceFiles(
    [{ path: "src/App.tsx", content: "new app" }],
    [
      { path: "src/App.tsx", content: "old app" },
      { path: "src/Unreadable.ts", content: "last saved copy" },
      { path: "src/Deleted.ts", content: "remove me" },
    ],
    new Set(["src/Unreadable.ts"]),
  );
  assert.deepEqual(merged, [
    { path: "src/App.tsx", content: "new app" },
    { path: "src/Unreadable.ts", content: "last saved copy" },
  ]);
});

test("runtime manifest deletion list only contains valid, non-protected stale paths", () => {
  assert.deepEqual(
    getStaleWorkspacePaths(
      ["src/Old.tsx", "src/Keep.tsx", ".env.local", ".hudby/runtime.log", "../outside.ts"],
      ["src/Keep.tsx"],
    ),
    ["src/Old.tsx"],
  );
});

test("runtime manifest enforces source file count and aggregate size", () => {
  assert.deepEqual(getWorkspaceManifest([{ path: "src/App.tsx", content: "export default 1;" }]), [
    { path: "src/App.tsx", content: "export default 1;" },
  ]);
  assert.throws(() => getWorkspaceManifest(Array.from({ length: 251 }, (_, index) => ({
    path: "src/file-" + index + ".ts", content: "x",
  }))), /too many source files/);
  assert.throws(() => getWorkspaceManifest([{ path: "src/large.ts", content: "x".repeat(2 * 1024 * 1024 + 1) }]), /2 MB/);
});

test("runtime scripts install dependencies, bind the preview port and protect internal files", () => {
  const scripts = buildRuntimeScripts();
  assert.match(scripts.start, /^#!\/usr\/bin\/env bash\nset -u\ncd \/vercel\/sandbox\n/);
  assert.ok(scripts.start.split("\n").length > 20);
  const shellSyntax = spawnSync("bash", ["-n"], { input: scripts.start, encoding: "utf8" });
  assert.equal(shellSyntax.status, 0, shellSyntax.stderr);
  const serverSyntax = spawnSync(process.execPath, ["--input-type=module", "--check"], { input: scripts.staticServer, encoding: "utf8" });
  assert.equal(serverSyntax.status, 0, serverSyntax.stderr);
  assert.match(scripts.start, /npm ci --no-audit --no-fund/);
  assert.match(scripts.start, /npm install --no-audit --no-fund/);
  assert.match(scripts.start, /for attempt in \$\(seq 1 60\)/);
  assert.match(scripts.start, /echo running > \.hudby\/runtime\.status/);
  assert.match(scripts.start, /Preview server did not become healthy within 60 seconds/);
  assert.match(scripts.start, /--host 0\.0\.0\.0 --port 3000/);
  assert.match(scripts.start, /--hostname 0\.0\.0\.0 --port 3000/);
  assert.match(scripts.start, /fetch\('http:\/\/127\.0\.0\.1:3000'\)\.then\(\(\)=>process\.exit\(0\)\)/);
  assert.doesNotMatch(scripts.start, /response\.ok/);
  assert.doesNotMatch(scripts.start, /OLD_PID|OLD_DEV_PID|runtime\.pid/);
  assert.match(scripts.staticServer, /realpath/);
  assert.match(scripts.staticServer, /await realpath\(join\(actual, 'index.html'\)\)/);
  assert.match(scripts.staticServer, /await realpath\(join\(root, 'index.html'\)\)/);
  assert.match(scripts.staticServer, /Path escapes workspace/);
  assert.match(scripts.staticServer, /\.hudby/);
  assert.match(scripts.staticServer, /\.env/);
  assert.doesNotMatch(scripts.start, /SUPABASE_SERVICE_ROLE_KEY|OPENROUTER_API_KEY|VERCEL_OIDC_TOKEN/);
});

test("agent runtime commands are restricted to safe single commands", () => {
  assert.equal(validateAgentCommand("npm run build"), "npm run build");
  assert.equal(validateAgentCommand("npx tsc --noEmit"), "npx tsc --noEmit");
  assert.equal(validateAgentCommand("git diff --stat"), "git diff --stat");
  for (const command of [
    "",
    "npm run build && npm test",
    "npm run build; rm -rf .",
    "npm run build > build.log",
    "curl https://example.com",
    "git push origin main",
    "node -e process.exit(0)",
    "npm run build\nrm -rf .",
  ]) {
    assert.throws(() => validateAgentCommand(command), /safe command|not available|cannot modify|Inline Node/);
  }
});

test("runtime requires MFA step-up only when the session has a higher next assurance level", () => {
  assert.equal(isMfaStepUpRequired({ currentLevel: "aal1", nextLevel: "aal2" }), true);
  assert.equal(isMfaStepUpRequired({ currentLevel: "aal2", nextLevel: "aal2" }), false);
  assert.equal(isMfaStepUpRequired({ currentLevel: "aal1", nextLevel: "aal1" }), false);
  assert.equal(isMfaStepUpRequired(null), false);
});

test("runtime workspace preparation is performed once by the request handler", () => {
  const runtimeSource = readFileSync(new URL("./code-runtime.ts", import.meta.url), "utf8");
  assert.doesNotMatch(runtimeSource, /onCreate:\s*prepare|onResume:\s*prepare/);
  assert.equal(
    (runtimeSource.match(/await prepareSandbox\(sandbox, files, getWorkspaceHash\(files\)\)/g) || []).length,
    1,
  );
});

test("Vercel Sandbox loads from the Node function CommonJS runtime", () => {
  const sdk = require("@vercel/sandbox");
  assert.equal(typeof sdk.Sandbox, "function");
  assert.equal(typeof sdk.Sandbox.getOrCreate, "function");
});
