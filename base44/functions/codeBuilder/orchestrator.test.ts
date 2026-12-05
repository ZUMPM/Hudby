import {
  stripGeneratedTransportArtifacts,
  validateGeneratedFile,
  validateLocalImports,
} from "./generatedFileValidation.ts";
import { planTask, validateLocalWorkspacePath } from "./orchestrator.ts";
import { createLocalAgentTools } from "./localAgentTools.ts";
import { createLocalFrontendPrompt } from "./prompts.ts";
import {
  createLocalWorkspacePlan,
  createLocalWorkspaceScaffold,
} from "./localWorkspaceScaffold.ts";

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

Deno.test(
  "new local workspaces get a deterministic plan and a runnable React scaffold",
  () => {
    const plan = createLocalWorkspacePlan("Build a booking dashboard");
    if (plan.task_type !== "build") {
      throw new Error("Expected a new local build task.");
    }
    if (
      plan.impacted_files.map((file) => file.path).join(",") !==
        "src/App.tsx,src/styles.css"
    ) {
      throw new Error(
        "The first AI generation should be bounded to the app and its stylesheet.",
      );
    }

    const files = createLocalWorkspaceScaffold();
    const byPath = new Map<string, string>(
      files.map((file): [string, string] => [file.path, file.content]),
    );
    for (
      const path of [
        "package.json",
        "index.html",
        "vite.config.ts",
        "tsconfig.json",
        "src/main.tsx",
        "src/App.tsx",
        "src/styles.css",
      ]
    ) {
      if (!byPath.has(path)) {
        throw new Error("Missing starter file: " + path);
      }
    }
    if (!String(byPath.get("index.html")).includes("/src/main.tsx")) {
      throw new Error("The starter HTML must load its React entry point.");
    }
    if (!String(byPath.get("src/main.tsx")).includes("./App")) {
      throw new Error("The React entry point must import the starter App.");
    }
    JSON.parse(String(byPath.get("package.json")));
  },
);

Deno.test(
  "blank local builds create a deterministic task without calling the AI planner",
  async () => {
    const createdTasks: unknown[] = [];
    const base44 = {
      entities: {
        CodeProjectFile: {
          filter: () => Promise.resolve({ items: [] }),
        },
        CodeProject: {
          update: (_id: string, patch: Record<string, unknown>) =>
            Promise.resolve(patch),
        },
      },
      asServiceRole: {
        entities: {
          CodeTask: {
            create: (task: Record<string, unknown>) => {
              const created = { id: "task-local-1", ...task };
              createdTasks.push(created);
              return Promise.resolve(created);
            },
          },
        },
      },
    };
    const project = {
      id: "project-local-1",
      title: "Test local project",
      description: "Build a booking dashboard",
      hosting_provider: "local",
      created_by_id: "user-local-1",
      code_files: [],
      messages: [],
      plan: {},
    };

    const result = await planTask(
      base44,
      project,
      "user-local-1",
      "Build a booking dashboard",
      {},
    );
    if (createdTasks.length !== 1 || result.task?.id !== "task-local-1") {
      throw new Error("Expected the deterministic local task to be persisted.");
    }
    if (result.usage.completion_tokens !== 0) {
      throw new Error(
        "A blank local workspace must not spend tokens on a separate planning call.",
      );
    }
    if (result.task.plan.__generation_mode !== "direct_local") {
      throw new Error(
        "The direct-local generation mode must survive task persistence.",
      );
    }
    if (
      result.task.plan.impacted_files
        .map((file: { path: string }) => file.path)
        .join(",") !== "src/App.tsx,src/styles.css"
    ) {
      throw new Error("Expected the bounded app and stylesheet task plan.");
    }
  },
);

Deno.test("local frontend prompt keeps architecture stable and limits first-generation polish to CSS", () => {
  const appPrompt = createLocalFrontendPrompt({
    project: { title: "Studio site", framework: "React + Vite + TypeScript" },
    target: {
      path: "src/App.tsx",
      summary: "Build landing page and simple pages",
    },
    instruction:
      "Build a premium studio website with Home, Work and Contact pages.",
    current: null,
  });
  for (
    const required of [
      "exceptionally polished",
      "browser-only website frontend",
      "Never invent or import new local files",
      "backend endpoints",
      "tiny client-side page switcher",
      "distinct page content/layout",
      "VISUAL DESIGN PRIORITY",
      "initial viewport visually impressive",
      "complete file source only",
    ]
  ) {
    if (!appPrompt.includes(required)) {
      throw new Error(
        "App prompt is missing its established contract: " + required,
      );
    }
  }
  if (
    appPrompt.includes("FIRST-GENERATION HEADER/FOOTER POLISH") ||
    appPrompt.includes("READABILITY AND SPACING PRIORITY")
  ) {
    throw new Error(
      "Visual polish must not alter the App.tsx generation prompt.",
    );
  }

  const firstStylesPrompt = createLocalFrontendPrompt({
    project: { title: "Studio site", framework: "React + Vite + TypeScript" },
    target: { path: "src/styles.css", summary: "Style the website" },
    instruction: "Build a premium studio website.",
    current: null,
  });
  for (
    const required of [
      "FIRST-GENERATION HEADER/FOOTER POLISH (CSS ONLY)",
      "Target the header, navigation and footer using semantic element selectors where available",
      "consistent container alignment",
      "navigation wrap naturally on mobile",
      "leave the rest of the layout and all working behaviour alone",
    ]
  ) {
    if (!firstStylesPrompt.includes(required)) {
      throw new Error(
        "First-generation CSS prompt is missing its narrow visual guard: " +
          required,
      );
    }
  }

  const followUpStylesPrompt = createLocalFrontendPrompt({
    project: { title: "Studio site", framework: "React + Vite + TypeScript" },
    target: { path: "src/styles.css", summary: "Refine the existing website" },
    instruction: "Improve the existing site's layout.",
    current: ":root { --space: 1rem; }",
  });
  if (followUpStylesPrompt.includes("FIRST-GENERATION HEADER/FOOTER POLISH")) {
    throw new Error("Follow-up edits must retain the unchanged #90 prompt.");
  }

  if (
    /production-grade app architecture|real data flow|Supabase Edge Function/
      .test(appPrompt)
  ) {
    throw new Error(
      "Local frontend generation must not inherit full-stack implementation requirements.",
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
