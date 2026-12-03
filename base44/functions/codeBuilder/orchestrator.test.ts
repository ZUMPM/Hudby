import {
  stripGeneratedTransportArtifacts,
  validateGeneratedFile,
  validateLocalImports,
} from "./generatedFileValidation.ts";
import { validateLocalWorkspacePath } from "./orchestrator.ts";
import { createLocalAgentTools } from "./localAgentTools.ts";

Deno.test("local workspace path validation blocks traversal, secrets, and generated directories", () => {
  for (
    const path of [
      "../secrets.txt",
      "/etc/passwd",
      "src\\\\App.tsx",
      "node_modules/react/index.js",
      "dist/assets/app.js",
      "src/.env.local",
      "keys/private.pem",
      ".git/config",
    ]
  ) {
    let rejected = false;
    try {
      validateLocalWorkspacePath(path);
    } catch {
      rejected = true;
    }
    if (!rejected) {
      throw new Error(
        "Expected unsafe local workspace path to be rejected: " + path,
      );
    }
  }

  for (
    const path of [
      "src/App.tsx",
      "package.json",
      "public/robots.txt",
      ".env.example",
    ]
  ) {
    if (validateLocalWorkspacePath(path) !== path) {
      throw new Error(
        "Expected valid local workspace path to be preserved: " + path,
      );
    }
  }
});

Deno.test("local agent tools inspect the workspace and write only the assigned file", async () => {
  const generatedByPath = new Map();
  const writes = [];
  const tools = createLocalAgentTools({
    target: { path: "src/App.tsx" },
    project: {
      title: "Test workspace",
      framework: "React + Vite",
      build_command: "npm run build",
      plan: { project_memory: { decisions: ["Preserve existing routes"] } },
    },
    localFiles: [
      {
        path: "src/App.tsx",
        content: "export default function App() { return <main />; }",
      },
      { path: "src/lib/api.ts", content: "export const api = {};" },
    ],
    generatedByPath,
    validatePath: validateLocalWorkspacePath,
    onWrite: (file) => {
      writes.push(file);
      return Promise.resolve();
    },
  });

  if ("hudby_run_command" in tools.toolMap) {
    throw new Error(
      "The local workspace agent must not expose remote shell execution.",
    );
  }
  if (!tools.toolMap.hudby_validate_project_file) {
    throw new Error(
      "The local workspace agent must expose file validation instead of a remote runtime.",
    );
  }

  const listing = await tools.executeTool("hudby_list_project_files", "{}");
  if (!listing.includes("src/App.tsx") || !listing.includes("src/lib/api.ts")) {
    throw new Error("The agent should list real workspace files.");
  }

  const read = await tools.executeTool(
    "hudby_read_project_file",
    JSON.stringify({ path: "src/lib/api.ts" }),
  );
  if (!read.includes("export const api")) {
    throw new Error("The agent should read existing project source.");
  }

  const search = await tools.executeTool(
    "hudby_search_project_files",
    JSON.stringify({ query: "export const api" }),
  );
  if (!search.includes("src/lib/api.ts")) {
    throw new Error("The agent should find literal source matches.");
  }

  const content =
    "export default function App() { return <main>Updated</main>; }";
  const written = await tools.executeTool(
    "hudby_write_project_file",
    JSON.stringify({
      path: "src/App.tsx",
      content,
      summary: "Update the app shell",
    }),
  );
  if (!written.includes('"saved":true') || writes.length !== 1) {
    throw new Error(
      "The assigned file should be checkpointed through the write callback.",
    );
  }
  if (generatedByPath.get("src/App.tsx")?.content !== content) {
    throw new Error(
      "The written checkpoint should be available to subsequent tools.",
    );
  }

  const rejected = await tools.executeTool(
    "hudby_write_project_file",
    JSON.stringify({ path: "src/Other.tsx", content }),
  );
  if (!rejected.startsWith("Error:") || writes.length !== 1) {
    throw new Error("The agent must not write outside its assigned file.");
  }

  const validation = await tools.executeTool(
    "hudby_validate_project_file",
    JSON.stringify({ path: "src/App.tsx" }),
  );
  if (!validation.includes('"valid":true')) {
    throw new Error(
      "The agent should validate its generated file and local imports.",
    );
  }
});

Deno.test("generated CSS accepts balanced rules and ignores delimiters in strings/comments", () => {
  const css = `
    /* a comment with } ) ] */
    :root { --surface: url("data:image/svg+xml,<svg>{}</svg>"); }
    .card { content: "a } brace"; border-radius: 12px; }
    @media (max-width: 720px) { .card { padding: 1rem; } }
  `;
  const result = validateGeneratedFile("src/styles.css", css);
  if (!result.valid) throw new Error(result.message);
});

Deno.test("generated CSS rejects missing or mismatched closing delimiters", () => {
  const missing = validateGeneratedFile("styles.css", ".card { color: white;");
  if (missing.valid || !missing.message.includes("Unclosed")) {
    throw new Error("Expected missing CSS brace to be rejected.");
  }
  const mismatch = validateGeneratedFile(
    "styles.css",
    ".card { color: white; ) }",
  );
  if (mismatch.valid || !mismatch.message.includes("Unexpected closing")) {
    throw new Error("Expected mismatched CSS delimiter to be rejected.");
  }
});

Deno.test("generated CSS rejects unterminated comments and strings", () => {
  for (
    const [source, expected] of [
      [".card { color: red; /* unfinished", "Unterminated CSS comment"],
      [".card { content: 'unfinished; }", "Unterminated CSS string"],
    ]
  ) {
    const result = validateGeneratedFile("styles.css", source);
    if (result.valid || !result.message.includes(expected)) {
      throw new Error("Expected CSS structural issue: " + expected);
    }
  }
});

Deno.test("generated JSON is parsed before it can be committed", () => {
  if (
    !validateGeneratedFile("package.json", '{"scripts":{"build":"vite build"}}')
      .valid
  ) {
    throw new Error("Valid JSON should pass.");
  }
  const invalid = validateGeneratedFile("package.json", '{"scripts":');
  if (invalid.valid || !invalid.message.includes("Invalid JSON")) {
    throw new Error("Malformed JSON should be rejected.");
  }
});

Deno.test("unsupported source types are deferred to the actual project build", () => {
  const result = validateGeneratedFile(
    "src/App.tsx",
    "export default function App() { return <main />; }",
  );
  if (!result.valid || !result.message.includes("deferred")) {
    throw new Error(
      "TSX must not be rejected by the conservative structural validator.",
    );
  }
});

Deno.test("generated file output strips known trailing transport markers only", () => {
  const raw = "module.exports = { plugins: {} };\n</content>\n</parameter>";
  const clean = stripGeneratedTransportArtifacts(raw);
  if (clean !== "module.exports = { plugins: {} };") {
    throw new Error(
      "Trailing transport markers should be removed without changing file content.",
    );
  }
  const embedded = validateGeneratedFile(
    "postcss.config.js",
    "module.exports = {};\n</parameter>\n// more source",
  );
  if (embedded.valid || !embedded.message.includes("transport marker")) {
    throw new Error(
      "Embedded transport markers must be rejected before commit.",
    );
  }
});

Deno.test("module-type validation rejects CommonJS exports in ESM .js files", () => {
  const invalid = validateGeneratedFile(
    "postcss.config.js",
    "module.exports = {};",
    "module",
  );
  if (invalid.valid || !invalid.message.includes("type")) {
    throw new Error(
      "A CommonJS PostCSS config must not pass under package.json type=module.",
    );
  }
  const valid = validateGeneratedFile(
    "postcss.config.cjs",
    "module.exports = {};",
    "module",
  );
  if (!valid.valid) {
    throw new Error("A .cjs config should remain valid in an ESM package.");
  }
  const invalidCjs = validateGeneratedFile(
    "postcss.config.cjs",
    "export default {};",
    "module",
  );
  if (invalidCjs.valid || !invalidCjs.message.includes("CommonJS")) {
    throw new Error("A .cjs config must not contain ESM exports.");
  }
});

Deno.test("module-type validation is scoped to Node config files", () => {
  const sourceFile = validateGeneratedFile(
    "src/lib/example.js",
    "module.exports = {};",
    "module",
  );
  if (!sourceFile.valid) {
    throw new Error(
      "A general source file must not be rejected by the config-only module guard.",
    );
  }
});

Deno.test("generated local import validation accepts existing relative and src alias modules", () => {
  const result = validateLocalImports([
    {
      path: "src/config/airtable.js",
      content:
        'import schema from "./airtableFormSchema.js";\nimport { api } from "@/lib/api";',
    },
  ], [
    "src/config/airtable.js",
    "src/config/airtableFormSchema.js",
    "src/lib/api.ts",
  ]);
  if (!result.valid) throw new Error(result.message);
});

Deno.test("generated local import validation rejects missing modules before deploy", () => {
  const result = validateLocalImports([
    {
      path: "src/config/airtable.js",
      content: 'import schema from "./airtableFormSchema.js";',
    },
  ], ["src/config/airtable.js"]);
  if (
    result.valid ||
    result.missing[0]?.resolvedPath !== "src/config/airtableFormSchema.js"
  ) {
    throw new Error(
      "A missing generated module must be reported before publishing.",
    );
  }
});

Deno.test("short but valid TypeScript declaration files are accepted", () => {
  const source = '/// <reference types="vite/client" />';
  if (source.length >= 40) {
    throw new Error(
      "Regression fixture must remain shorter than the old 40-character cutoff.",
    );
  }
  const result = validateGeneratedFile("src/vite-env.d.ts", source);
  if (!result.valid) {
    throw new Error(
      "A valid Vite environment declaration must not be rejected: " +
        result.message,
    );
  }
});
