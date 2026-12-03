import {
  validateGeneratedFile,
  validateLocalImports,
  validateNpmPackageManifest,
} from "./generatedFileValidation.ts";

type WorkspaceFile = { path: string; content: string };
type AgentProject = {
  title?: string;
  framework?: string;
  build_command?: string;
  output_dir?: string;
  architecture?: { summary?: string };
  plan?: { project_memory?: Record<string, unknown> };
};

type AgentContext = {
  target: { path: string };
  project: AgentProject;
  localFiles: WorkspaceFile[];
  generatedByPath: Map<string, WorkspaceFile>;
  validatePath: (path: string) => string;
  onWrite: (file: WorkspaceFile) => Promise<void>;
};

const TOOL_DEFINITIONS = [
  {
    name: "hudby_inspect_project",
    description:
      "Inspect the actual project framework, build settings, architecture summary, and saved project decisions.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "hudby_list_project_files",
    description:
      "List the real files in the current project workspace, including generated checkpoints.",
    parameters: {
      type: "object",
      properties: {
        prefix: {
          type: "string",
          description: "Optional path prefix to narrow the listing.",
        },
      },
      additionalProperties: false,
    },
  },
  {
    name: "hudby_read_project_file",
    description:
      "Read an existing project file or a file generated earlier in this task. Use this before editing unfamiliar code.",
    parameters: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
      additionalProperties: false,
    },
  },
  {
    name: "hudby_search_project_files",
    description:
      "Search project source using a literal, case-insensitive text query. Returns matching file paths and line excerpts.",
    parameters: {
      type: "object",
      properties: { query: { type: "string", minLength: 1, maxLength: 160 } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "hudby_write_project_file",
    description:
      "Write the complete contents of the single file currently assigned to you. The file is validated and checkpointed immediately. Do not return source code as plain text instead of using this tool.",
    parameters: {
      type: "object",
      properties: {
        path: { type: "string" },
        content: { type: "string" },
        summary: { type: "string", maxLength: 500 },
      },
      required: ["path", "content"],
      additionalProperties: false,
    },
  },
  {
    name: "hudby_validate_project_file",
    description:
      "Validate the current generated file's structure and local imports against the actual workspace.",
    parameters: {
      type: "object",
      properties: { path: { type: "string" } },
      required: ["path"],
      additionalProperties: false,
    },
  },
  {
    name: "hudby_validate_workspace",
    description:
      "Run HUDBY's workspace safety checks: generated file structure, local import graph, and npm package availability.",
    parameters: { type: "object", properties: {}, additionalProperties: false },
  },
  {
    name: "hudby_run_command",
    description:
      "Run one project build, test, lint, typecheck, or inspection command in the isolated HUDBY Vercel Sandbox. Use a single command such as npm run build or npm test; never use shell chaining, redirection, network utilities, destructive commands, or commands that access secrets. Review the output and fix failures before finishing.",
    parameters: {
      type: "object",
      properties: {
        command: { type: "string", minLength: 1, maxLength: 2000 },
      },
      required: ["command"],
      additionalProperties: false,
    },
  },
].map((tool) => ({
  type: "function",
  function: {
    name: tool.name,
    description: tool.description,
    parameters: tool.parameters,
  },
}));

export function createLocalAgentTools(context: AgentContext) {
  const toolMap = Object.fromEntries(
    TOOL_DEFINITIONS.map((tool) => [
      tool.function.name,
      {
        kind: tool.function.name === "hudby_run_command"
          ? "external_code"
          : "local_code",
        name: tool.function.name,
      },
    ]),
  );

  const getFiles = (): WorkspaceFile[] => {
    const merged = new Map<string, WorkspaceFile>(
      context.localFiles.map((file) => [file.path, file]),
    );
    for (const [path, file] of context.generatedByPath) merged.set(path, file);
    return [...merged.values()].sort((left, right) =>
      left.path.localeCompare(right.path)
    );
  };

  const executeTool = async (
    name: string,
    rawArguments: string,
  ): Promise<string> => {
    let args: Record<string, unknown>;
    try {
      args = JSON.parse(rawArguments || "{}");
    } catch {
      return "Error: Tool arguments must be valid JSON.";
    }

    try {
      if (name === "hudby_inspect_project") {
        return JSON.stringify({
          title: String(context.project?.title || ""),
          framework: String(context.project?.framework || "unknown"),
          build_command: String(context.project?.build_command || ""),
          output_dir: String(context.project?.output_dir || ""),
          architecture: context.project?.architecture?.summary || "",
          project_memory: context.project?.plan?.project_memory || {},
        }).slice(0, 8000);
      }

      if (name === "hudby_list_project_files") {
        const prefix = String(args.prefix || "");
        return JSON.stringify(
          getFiles()
            .filter((file) => !prefix || file.path.startsWith(prefix))
            .map((file) => ({
              path: file.path,
              bytes: new TextEncoder().encode(file.content).byteLength,
              generated: context.generatedByPath.has(file.path),
            })),
        ).slice(0, 12000);
      }

      if (name === "hudby_read_project_file") {
        const path = context.validatePath(String(args.path || ""));
        const file = getFiles().find((item) => item.path === path);
        if (!file) {
          return "Error: File not found in this project workspace: " + path;
        }
        return file.content.slice(0, 24000);
      }

      if (name === "hudby_search_project_files") {
        const query = String(args.query || "").trim().toLowerCase();
        if (!query || query.length > 160) {
          return "Error: Provide a search query between 1 and 160 characters.";
        }
        const matches: Array<{ path: string; line: number; excerpt: string }> =
          [];
        for (const file of getFiles()) {
          const lines = file.content.split(/\r?\n/);
          for (let index = 0; index < lines.length; index++) {
            if (!lines[index].toLowerCase().includes(query)) continue;
            matches.push({
              path: file.path,
              line: index + 1,
              excerpt: lines[index].slice(0, 500),
            });
            if (matches.length >= 30) break;
          }
          if (matches.length >= 30) break;
        }
        return JSON.stringify({ matches, truncated: matches.length >= 30 })
          .slice(0, 12000);
      }

      if (name === "hudby_write_project_file") {
        const path = context.validatePath(String(args.path || ""));
        if (path !== context.target.path) {
          return "Error: This generation step is scoped to " +
            context.target.path + ". Do not modify unrelated files.";
        }
        if (typeof args.content !== "string" || !args.content.trim()) {
          return "Error: Provide the complete, non-empty source file content.";
        }
        if (
          new TextEncoder().encode(args.content).byteLength > 2 * 1024 * 1024
        ) {
          return "Error: The generated file exceeds HUDBY's 2 MB per-file limit.";
        }
        const validation = validateGeneratedFile(path, args.content);
        if (!validation.valid) return "Error: " + validation.message;
        const file = { path, content: args.content };
        await context.onWrite(file);
        context.generatedByPath.set(path, file);
        return JSON.stringify({
          saved: true,
          path,
          bytes: new TextEncoder().encode(file.content).byteLength,
          summary: String(args.summary || "").slice(0, 500),
          validation: validation.message,
        });
      }

      if (name === "hudby_validate_project_file") {
        const path = context.validatePath(String(args.path || ""));
        const file = context.generatedByPath.get(path);
        if (!file) {
          return "Error: Write the assigned file before validating it.";
        }
        const structure = validateGeneratedFile(path, file.content);
        const imports = validateLocalImports(
          [file],
          getFiles().map((item) => item.path),
        );
        return JSON.stringify({
          valid: structure.valid && imports.valid,
          structure,
          imports: imports.valid ? { valid: true } : imports,
        }).slice(0, 10000);
      }

      if (name === "hudby_run_command") {
        return "Error: This tool must be executed by HUDBY's authenticated isolated runtime client.";
      }

      if (name === "hudby_validate_workspace") {
        const files = getFiles();
        const generated = [...context.generatedByPath.values()];
        const invalid = generated
          .map((file) => ({
            path: file.path,
            ...validateGeneratedFile(file.path, file.content),
          }))
          .filter((result) => !result.valid);
        const imports = validateLocalImports(
          generated,
          files.map((file) => file.path),
        );
        const packageFile = files.find((file) => file.path === "package.json");
        const packages = packageFile
          ? await validateNpmPackageManifest(packageFile.content)
          : {
            valid: true,
            message:
              "No package.json is present; package validation is not applicable.",
          };
        return JSON.stringify({
          valid: invalid.length === 0 && imports.valid && packages.valid,
          invalid_files: invalid,
          imports,
          packages,
        }).slice(0, 12000);
      }

      return "Error: Unknown HUDBY project tool.";
    } catch (error) {
      return "Error: " +
        String(error instanceof Error ? error.message : error).slice(0, 1000);
    }
  };

  return { dsTools: TOOL_DEFINITIONS, toolMap, executeTool };
}
