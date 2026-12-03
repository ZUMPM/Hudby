import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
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
  getSandboxWorkspaceBootstrap,
  ensureSandboxWorkspace,
  getRuntimeStatusState,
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

test("sandbox workspace bootstrap creates its working directory from a guaranteed existing cwd", () => {
  assert.deepEqual(getSandboxWorkspaceBootstrap(), {
    cmd: "mkdir",
    args: ["-p", "/vercel/sandbox/.hudby"],
    cwd: "/",
    timeoutMs: 5000,
  });
  assert.deepEqual(getSandboxWorkspaceBootstrap("/workspace"), {
    cmd: "mkdir",
    args: ["-p", "/workspace/.hudby"],
    cwd: "/",
    timeoutMs: 5000,
  });
  assert.throws(() => getSandboxWorkspaceBootstrap("relative/path"), /absolute/);
  assert.throws(() => getSandboxWorkspaceBootstrap("/"), /non-root/);
});

test("sandbox workspace bootstrap runs from root and fails closed when creation fails", async () => {
  const calls = [];
  await ensureSandboxWorkspace({
    runCommand: async (options) => {
      calls.push(options);
      return { exitCode: 0 };
    },
  });
  assert.deepEqual(calls, [getSandboxWorkspaceBootstrap()]);
  await assert.rejects(
    ensureSandboxWorkspace({ runCommand: async () => ({ exitCode: 1 }) }),
    /Unable to create the isolated workspace directory/,
  );
});

test("runtime status polling bootstraps a missing workspace before probing its cwd", () => {
  const runtimeSource = readFileSync(new URL("./code-runtime.ts", import.meta.url), "utf8");
  const statusSource = runtimeSource.slice(
    runtimeSource.indexOf("async function getRuntimeStatus"),
    runtimeSource.indexOf("async function syncSandboxFilesToSupabase"),
  );
  assert.ok(statusSource.includes("await ensureSandboxWorkspace(sandbox, SANDBOX_CWD)"));
  assert.ok(statusSource.indexOf("await ensureSandboxWorkspace(sandbox, SANDBOX_CWD)") < statusSource.indexOf("sandbox.runCommand"));
});

test("runtime status surfaces sandbox command startup errors instead of polling forever", () => {
  assert.equal(getRuntimeStatusState({
    installStatus: "pending",
    runtimeStatus: "",
    healthy: false,
    probeError: "failed to start process: chdir /vercel/sandbox: no such file or directory",
  }), "error");
  assert.equal(getRuntimeStatusState({
    installStatus: "pending",
    runtimeStatus: "",
    healthy: false,
    probeError: null,
  }), "provisioning");
  assert.equal(getRuntimeStatusState({
    installStatus: "ready",
    runtimeStatus: "running",
    healthy: true,
    probeError: null,
  }), "running");
});

test("runtime scripts install dependencies, bind the preview port and protect internal files", () => {
  const scripts = buildRuntimeScripts();
  assert.ok(scripts.start.includes("cd '/vercel/sandbox'"));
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


test("generated runtime starts a real npm dev server and reports readiness", async (t) => {
  if (process.platform !== "linux") {
    t.skip("The Vercel Sandbox startup script targets the Linux runtime image.");
    return;
  }

  const workspaceDir = await mkdtemp(join(tmpdir(), "hudby-runtime-npm-"));
  const cleanup = async () => {
    const pidText = await readFile(join(workspaceDir, ".hudby", "dev.pid"), "utf8").catch(() => "");
    const pid = Number(pidText.trim());
    if (Number.isInteger(pid) && pid > 1) {
      try { process.kill(pid, "SIGTERM"); } catch {}
    }
    await rm(workspaceDir, { recursive: true, force: true });
  };
  t.after(cleanup);

  await writeFile(join(workspaceDir, "package.json"), JSON.stringify({
    name: "hudby-runtime-smoke",
    version: "1.0.0",
    private: true,
    scripts: { dev: "node server.mjs" },
  }));
  await writeFile(join(workspaceDir, "server.mjs"), [
    "import { createServer } from 'node:http';",
    "createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/plain' }); res.end('hudby-runtime-ready'); }).listen(3000, '0.0.0.0');",
  ].join("\n"));

  const scripts = buildRuntimeScripts({ workspaceDir });
  await mkdir(join(workspaceDir, ".hudby"), { recursive: true });
  await writeFile(join(workspaceDir, ".hudby", "start-runtime.sh"), scripts.start);
  await writeFile(join(workspaceDir, ".hudby", "static-server.mjs"), scripts.staticServer);

  const child = spawn("bash", [join(workspaceDir, ".hudby", "start-runtime.sh")], {
    cwd: workspaceDir,
    detached: true,
    stdio: "ignore",
  });
  t.after(() => {
    try { process.kill(-child.pid, "SIGTERM"); } catch {}
  });

  let ready = false;
  let lastResponse = "";
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const runtimeStatus = await readFile(join(workspaceDir, ".hudby", "runtime.status"), "utf8").catch(() => "");
    if (runtimeStatus.trim() === "running") {
      try {
        const response = await fetch("http://127.0.0.1:3000");
        lastResponse = await response.text();
        if (response.status === 200 && lastResponse === "hudby-runtime-ready") {
          ready = true;
          break;
        }
      } catch {}
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }

  if (!ready) {
    const [runtimeStatus, installStatus, installLog, devLog] = await Promise.all([
      readFile(join(workspaceDir, ".hudby", "runtime.status"), "utf8").catch(() => ""),
      readFile(join(workspaceDir, ".hudby", "install.status"), "utf8").catch(() => ""),
      readFile(join(workspaceDir, ".hudby", "install.log"), "utf8").catch(() => ""),
      readFile(join(workspaceDir, ".hudby", "dev.log"), "utf8").catch(() => ""),
    ]);
    assert.fail("Runtime did not become healthy. " + JSON.stringify({ runtimeStatus, installStatus, installLog, devLog, lastResponse }));
  }

  assert.equal((await readFile(join(workspaceDir, ".hudby", "install.status"), "utf8")).trim(), "ready");
});

test("generated static fallback serves a workspace without package.json", async (t) => {
  if (process.platform !== "linux") {
    t.skip("The Vercel Sandbox startup script targets the Linux runtime image.");
    return;
  }

  const workspaceDir = await mkdtemp(join(tmpdir(), "hudby-runtime-static-"));
  await mkdir(join(workspaceDir, ".hudby"), { recursive: true });
  await writeFile(join(workspaceDir, "index.html"), "<main>hudby-static-ready</main>");
  const scripts = buildRuntimeScripts({ workspaceDir });
  await writeFile(join(workspaceDir, ".hudby", "start-runtime.sh"), scripts.start);
  await writeFile(join(workspaceDir, ".hudby", "static-server.mjs"), scripts.staticServer);
  const child = spawn("bash", [join(workspaceDir, ".hudby", "start-runtime.sh")], {
    cwd: workspaceDir,
    detached: true,
    stdio: "ignore",
  });
  t.after(async () => {
    try { process.kill(-child.pid, "SIGTERM"); } catch {}
    await rm(workspaceDir, { recursive: true, force: true });
  });

  let responseText = "";
  let ready = false;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const status = await readFile(join(workspaceDir, ".hudby", "runtime.status"), "utf8").catch(() => "");
    if (status.trim() === "running") {
      try {
        const response = await fetch("http://127.0.0.1:3000");
        responseText = await response.text();
        if (response.status === 200 && responseText.includes("hudby-static-ready")) {
          ready = true;
          break;
        }
      } catch {}
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  assert.equal(ready, true, "Static workspace preview did not become healthy: " + responseText);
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
  assert.ok(
    runtimeSource.indexOf("await claimSession(supabase, project.id, sandboxName)") <
      runtimeSource.indexOf("await stopOtherOwnerSandboxes(supabase, user, project.id, sandboxName)"),
    "A rejected runtime lease must not stop another workspace's sandbox.",
  );
});

test("Vercel Sandbox loads from the Node function CommonJS runtime", () => {
  const sdk = require("@vercel/sandbox");
  assert.equal(typeof sdk.Sandbox, "function");
  assert.equal(typeof sdk.Sandbox.getOrCreate, "function");
});
