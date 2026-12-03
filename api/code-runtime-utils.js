export function isMfaStepUpRequired(assurance) {
  return assurance?.nextLevel === "aal2" && assurance?.currentLevel !== "aal2";
}

export function validateAgentCommand(command) {
  const value = String(command || "").trim();
  const reject = (message) => {
    const error = new Error(message);
    error.statusCode = 400;
    throw error;
  };
  if (!value || value.length > 2000 || /[\r\n;&|<>\x60$]/.test(value)) {
    reject("Agent commands must be a single safe command without shell chaining or redirection.");
  }
  const [binary, subcommand] = value.split(/\s+/, 2);
  const allowed = new Set(["npm", "npx", "pnpm", "yarn", "bun", "git", "ls", "find", "cat", "grep", "rg", "pwd", "node", "deno"]);
  if (!allowed.has(binary)) {
    reject("That command is not available to the Code agent. Use package scripts or supported project inspection commands.");
  }
  if (binary === "git" && !["status", "diff", "log", "show", "rev-parse"].includes(subcommand)) {
    reject("The Code agent can inspect Git state but cannot modify or publish repository history.");
  }
  if (binary === "node" && value.split(/\s+/).some((part) => part === "-e" || part === "--eval" || part === "-p" || part === "--print")) {
    reject("Inline Node evaluation is not available to the Code agent.");
  }
  return value;
}

import { createHash } from "node:crypto";
import { normalizeCodeProjectFiles } from "../src/lib/codeProjectFiles.js";

export const RUNTIME_MAX_FILES = 250;
export const RUNTIME_MAX_TOTAL_BYTES = 20 * 1024 * 1024;
export const RUNTIME_DEFAULT_ALLOWED_DOMAINS = [
  "registry.npmjs.org",
  "*.npmjs.org",
  "github.com",
  "*.github.com",
  "codeload.github.com",
  "objects.githubusercontent.com",
  "raw.githubusercontent.com",
  "api.github.com",
  "*.supabase.co",
];

export function getSandboxName(userId, projectId) {
  if (!userId || !projectId) throw new Error("A verified owner and project are required.");
  const digest = createHash("sha256").update(String(userId) + ":" + String(projectId)).digest("hex");
  return "hudby-" + digest.slice(0, 24);
}

export function getSandboxOwnerTag(userId) {
  if (!userId) throw new Error("A verified owner is required.");
  return createHash("sha256").update("hudby-owner:" + String(userId)).digest("hex").slice(0, 24);
}

export function normalizeAllowedDomain(value) {
  const raw = String(value || "").trim().toLowerCase();
  if (!raw || raw.length > 253 || raw.includes("/") || raw.includes(":") || raw.includes("@") || /\s/.test(raw)) return null;
  const wildcard = raw.startsWith("*.");
  const hostname = wildcard ? raw.slice(2) : raw;
  if (!hostname || hostname.includes("*") || !hostname.includes(".")) return null;
  if (hostname === "localhost" || hostname.endsWith(".localhost") ||
      hostname.endsWith(".local") || hostname.endsWith(".internal") ||
      hostname === "metadata.google.internal" ||
      /^\d{1,3}(?:\.\d{1,3}){3}$/.test(hostname)) return null;
  if (!/^[a-z0-9.-]+$/.test(hostname)) return null;
  const labels = hostname.split(".");
  if (labels.some((label) => !label || label.length > 63 || label.startsWith("-") || label.endsWith("-"))) return null;
  return wildcard ? "*." + hostname : hostname;
}

export function getRuntimeAllowedDomains(sourceSettings = {}) {
  const custom = Array.isArray(sourceSettings?.__hudby_runtime_allowed_domains)
    ? sourceSettings.__hudby_runtime_allowed_domains.slice(0, 20)
    : [];
  const domains = new Set(RUNTIME_DEFAULT_ALLOWED_DOMAINS);
  for (const candidate of custom) {
    const normalized = normalizeAllowedDomain(candidate);
    if (normalized) domains.add(normalized);
  }
  return [...domains];
}

export function mergePreservedWorkspaceFiles(files, existingRows, preservePaths) {
  const merged = new Map((Array.isArray(files) ? files : []).map((file) => [file.path, file]));
  const preserve = preservePaths instanceof Set ? preservePaths : new Set();
  for (const row of Array.isArray(existingRows) ? existingRows : []) {
    if (!preserve.has(row.path) || merged.has(row.path) || typeof row.content !== "string") continue;
    merged.set(row.path, { path: row.path, content: row.content });
  }
  return [...merged.values()].sort((left, right) => left.path.localeCompare(right.path));
}

export function getStaleWorkspacePaths(previousPaths, currentPaths) {
  const current = new Set(Array.isArray(currentPaths) ? currentPaths : []);
  const stale = [];
  for (const path of Array.isArray(previousPaths) ? previousPaths : []) {
    if (typeof path !== "string" || current.has(path)) continue;
    try {
      const normalized = normalizeCodeProjectFiles([{ path, content: "" }])[0];
      stale.push(normalized.path);
    } catch {
      // Ignore malformed or protected paths in a tampered runtime manifest.
    }
  }
  return [...new Set(stale)].sort();
}

export function getWorkspaceManifest(files) {
  const normalized = normalizeCodeProjectFiles(files);
  if (normalized.length > RUNTIME_MAX_FILES) {
    throw new Error("This workspace has too many source files for one runtime sync.");
  }
  const totalBytes = normalized.reduce((total, file) => total + new TextEncoder().encode(file.content).byteLength, 0);
  if (totalBytes > RUNTIME_MAX_TOTAL_BYTES) {
    throw new Error("This workspace exceeds the 20 MB runtime source limit.");
  }
  return normalized;
}

export function getSandboxWorkspaceBootstrap(workspaceDir = "/vercel/sandbox") {
  const directory = String(workspaceDir);
  if (!directory.startsWith("/") || directory === "/" || directory.includes("\r") || directory.includes("\n") || directory.includes("\0")) {
    throw new Error("The runtime workspace directory must be an absolute, non-root path.");
  }
  return {
    cmd: "mkdir",
    args: ["-p", directory + "/.hudby"],
    cwd: "/",
    timeoutMs: 5000,
  };
}

export async function ensureSandboxWorkspace(sandbox, workspaceDir = "/vercel/sandbox") {
  if (!sandbox || typeof sandbox.runCommand !== "function") {
    throw new Error("The isolated workspace runtime is unavailable.");
  }
  const result = await sandbox.runCommand(getSandboxWorkspaceBootstrap(workspaceDir));
  if (result?.exitCode !== 0) {
    throw new Error("Unable to create the isolated workspace directory.");
  }
  return result;
}

export function getRuntimeStatusState({ installStatus, runtimeStatus, healthy, probeError }) {
  if (probeError || installStatus === "failed" || runtimeStatus === "failed") return "error";
  if (healthy) return "running";
  if (installStatus === "installing") return "installing";
  if (runtimeStatus === "running") return "error";
  return "provisioning";
}

export function buildRuntimeScripts({ workspaceDir = "/vercel/sandbox" } = {}) {
  const runtimeWorkspaceDir = String(workspaceDir);
  if (!runtimeWorkspaceDir.startsWith("/") || /[\r\n\0]/.test(runtimeWorkspaceDir)) {
    throw new Error("The runtime workspace directory must be an absolute, single-line path.");
  }
  const shellQuotedWorkspaceDir = "'" + runtimeWorkspaceDir.replace(/'/g, "'\\''") + "'";
  const start = [
    "#!/usr/bin/env bash",
    "set -u",
    `cd ${shellQuotedWorkspaceDir}`,
    "mkdir -p .hudby",
    "CURRENT_HASH=static",
    "if [ -f package.json ]; then CURRENT_HASH=$(sha256sum package.json package-lock.json 2>/dev/null | sha256sum | awk '{print $1}'); fi",
    "PREVIOUS_HASH=$(cat .hudby/deps.hash 2>/dev/null || true)",
    "if node -e \"fetch('http://127.0.0.1:3000').then(()=>process.exit(0)).catch(()=>process.exit(1))\"; then",
    "  if [ \"$CURRENT_HASH\" = \"$PREVIOUS_HASH\" ] || [ \"$CURRENT_HASH\" = \"static\" ]; then",
    "    echo running > .hudby/runtime.status",
    "    exit 0",
    "  fi",
    "  echo failed > .hudby/runtime.status",
    "  echo 'Workspace dependencies changed while the preview server was active. Stop and restart the preview.' > .hudby/dev.log",
    "  exit 1",
    "fi",
    "echo starting > .hudby/runtime.status",
    "if [ -f package.json ]; then",
    "  if [ \"$CURRENT_HASH\" != \"$PREVIOUS_HASH\" ]; then",
    "    echo installing > .hudby/install.status",
    "    if [ -f package-lock.json ]; then npm ci --no-audit --no-fund > .hudby/install.log 2>&1; else npm install --no-audit --no-fund > .hudby/install.log 2>&1; fi",
    "    INSTALL_EXIT=$?",
    "    if [ \"$INSTALL_EXIT\" -ne 0 ]; then echo failed > .hudby/install.status; echo failed > .hudby/runtime.status; exit \"$INSTALL_EXIT\"; fi",
    "    CURRENT_HASH=$(sha256sum package.json package-lock.json 2>/dev/null | sha256sum | awk '{print $1}')",
    "    echo \"$CURRENT_HASH\" > .hudby/deps.hash",
    "  fi",
    "  echo ready > .hudby/install.status",
    "fi",
    "start_dev_server() {",
    "  if [ -f package.json ]; then",
    "    DEV_SCRIPT=$(node -e \"const p=require('./package.json');process.stdout.write(p.scripts?.dev || '')\")",
    "    START_SCRIPT=$(node -e \"const p=require('./package.json');process.stdout.write(p.scripts?.start || '')\")",
    "    if [ -n \"$DEV_SCRIPT\" ]; then",
    "      case \"$DEV_SCRIPT\" in *'next dev'*) npm run dev -- --hostname 0.0.0.0 --port 3000 ;; *) npm run dev -- --host 0.0.0.0 --port 3000 ;; esac",
    "    elif [ -n \"$START_SCRIPT\" ]; then",
    "      case \"$START_SCRIPT\" in *'next start'*) npm run start -- --hostname 0.0.0.0 --port 3000 ;; *) npm run start -- --host 0.0.0.0 --port 3000 ;; esac",
    "    else",
    "      node .hudby/static-server.mjs",
    "    fi",
    "  else",
    "    echo ready > .hudby/install.status",
    "    node .hudby/static-server.mjs",
    "  fi",
    "}",
    "start_dev_server > .hudby/dev.log 2>&1 &",
    "DEV_PID=$!",
    "echo \"$DEV_PID\" > .hudby/dev.pid",
    "for attempt in $(seq 1 60); do",
    "  if node -e \"fetch('http://127.0.0.1:3000').then(()=>process.exit(0)).catch(()=>process.exit(1))\"; then",
    "    echo running > .hudby/runtime.status",
    "    wait \"$DEV_PID\"",
    "    EXIT_CODE=$?",
    "    echo failed > .hudby/runtime.status",
    "    exit \"$EXIT_CODE\"",
    "  fi",
    "  if ! kill -0 \"$DEV_PID\" 2>/dev/null; then",
    "    wait \"$DEV_PID\"",
    "    EXIT_CODE=$?",
    "    echo failed > .hudby/runtime.status",
    "    exit \"$EXIT_CODE\"",
    "  fi",
    "  sleep 1",
    "done",
    "echo failed > .hudby/runtime.status",
    "echo 'Preview server did not become healthy within 60 seconds.' >> .hudby/dev.log",
    "pkill -TERM -P \"$DEV_PID\" 2>/dev/null || true",
    "kill -TERM \"$DEV_PID\" 2>/dev/null || true",
    "exit 1",
    "",
  ].join("\n");

  const staticServer = [
    "import { createServer } from 'node:http';",
    "import { readFile, realpath, stat } from 'node:fs/promises';",
    "import { extname, join, resolve, sep } from 'node:path';",
    "const root = await realpath(process.cwd());",
    "const mime = { '.html':'text/html; charset=utf-8','.js':'text/javascript; charset=utf-8','.mjs':'text/javascript; charset=utf-8','.css':'text/css; charset=utf-8','.json':'application/json','.svg':'image/svg+xml','.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.ico':'image/x-icon' };",
    "createServer(async (req, res) => {",
    "  try {",
    "    const url = new URL(req.url || '/', 'http://localhost');",
    "    const pathname = decodeURIComponent(url.pathname);",
    "    const segments = pathname.split('/').filter(Boolean).map((part) => part.toLowerCase());",
    "    if (segments.some((part) => ['.hudby','.git','.vercel','.cache','.turbo','node_modules','.npmrc','.yarnrc','.pypirc','.netrc','auth.json','credentials.json','.dockerconfigjson','id_rsa','id_ed25519'].includes(part) || part === '.env' || (part.startsWith('.env.') && part !== '.env.example') || /\\.(pem|key)$/i.test(part))) { res.writeHead(404); res.end('Not found'); return; }",
    "    let target = resolve(root, '.' + pathname);",
    "    if (target !== root && !target.startsWith(root + sep)) { res.writeHead(403); res.end('Forbidden'); return; }",
    "    try {",
    "      let actual = await realpath(target);",
    "      if (actual !== root && !actual.startsWith(root + sep)) throw new Error('Path escapes workspace');",
    "      const info = await stat(actual);",
    "      if (info.isDirectory()) actual = await realpath(join(actual, 'index.html'));",
    "      if (actual !== root && !actual.startsWith(root + sep)) throw new Error('Path escapes workspace');",
    "      const body = await readFile(actual);",
    "      res.writeHead(200, { 'content-type': mime[extname(actual).toLowerCase()] || 'application/octet-stream', 'cache-control': 'no-store' });",
    "      res.end(body);",
    "    } catch {",
    "      const indexPath = await realpath(join(root, 'index.html'));",
    "      if (indexPath !== root && !indexPath.startsWith(root + sep)) throw new Error('Path escapes workspace');",
    "      const body = await readFile(indexPath);",
    "      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });",
    "      res.end(body);",
    "    }",
    "  } catch { res.writeHead(400); res.end('Bad request'); }",
    "}).listen(3000, '0.0.0.0');",
    "",
  ].join("\n");

  return { start, staticServer };
}
