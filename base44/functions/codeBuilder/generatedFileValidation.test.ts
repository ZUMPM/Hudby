import {
  normalizePendingImportTargets,
  validateLocalImports,
} from "./generatedFileValidation.ts";

Deno.test("missing Airtable imports are caught before deployment", () => {
  const result = validateLocalImports(
    [{
      path: "src/config/airtable.js",
      content: \`import { getFormSchema } from './airtableFormSchema.js';
export const AIRTABLE = {};\`,
    }],
    ["src/config/airtable.js"],
  );
  if (result.valid) {
    throw new Error(
      "The missing Airtable helper should be caught before the hosting build.",
    );
  }
  if (!result.message.includes("airtableFormSchema.js")) {
    throw new Error("The missing import should be identified by path.");
  }
});

Deno.test("same-task dependencies resolve", () => {
  const result = validateLocalImports(
    [
      {
        path: "src/config/airtable.js",
        content: \`import { getFormSchema } from './airtableFormSchema.js';
export const AIRTABLE = {};\`,
      },
      {
        path: "src/config/airtableFormSchema.js",
        content: "export function getFormSchema() { return {}; }",
      },
    ],
    ["src/config/airtable.js", "src/config/airtableFormSchema.js"],
  );
  if (!result.valid) throw new Error(result.message);
});

Deno.test("alias imports resolve index files", () => {
  const result = validateLocalImports(
    [
      {
        path: "src/pages/Home.jsx",
        content: "import { Button } from '@/components/ui';",
      },
    ],
    ["src/pages/Home.jsx", "src/components/ui/index.jsx"],
  );
  if (!result.valid) throw new Error(result.message);
});

Deno.test("TSX page imports resolve to TSX", () => {
  const result = validateLocalImports(
    [{
      path: "src/App.tsx",
      content: 'import { DashboardPage } from "@/pages/DashboardPage";',
    }],
    ["src/App.tsx"],
  );
  if (result.missing[0]?.resolvedPath !== "src/pages/DashboardPage.tsx") {
    throw new Error("A missing TSX page import should resolve to a TSX file.");
  }
});

Deno.test("TSX utility imports resolve to TS", () => {
  const result = validateLocalImports(
    [{
      path: "src/App.tsx",
      content: 'import { cn } from "@/lib/utils";',
    }],
    ["src/App.tsx"],
  );
  if (result.missing[0]?.resolvedPath !== "src/lib/utils.ts") {
    throw new Error("A missing TSX utility import should resolve to a TS file.");
  }
});

Deno.test("pending imports migrate to TypeScript extensions", () => {
  const normalized = normalizePendingImportTargets(
    [
      { path: "src/pages/DashboardPage.js", action: "create" },
      { path: "src/lib/utils.js", action: "create" },
      { path: "src/Legacy.js", action: "delete" },
    ],
    [
      {
        importer: "src/App.tsx",
        specifier: "@/pages/DashboardPage",
        resolvedPath: "src/pages/DashboardPage.tsx",
      },
      {
        importer: "src/App.tsx",
        specifier: "@/lib/utils",
        resolvedPath: "src/lib/utils.ts",
      },
    ],
  );
  if (!normalized.changed) {
    throw new Error("Expected stale import targets to be upgraded.");
  }
  if (normalized.targets[0]?.path !== "src/pages/DashboardPage.tsx") {
    throw new Error("A legacy page target should be upgraded to TSX.");
  }
  if (normalized.targets[1]?.path !== "src/lib/utils.ts") {
    throw new Error("A legacy utility target should be upgraded to TS.");
  }
  if (normalized.targets[2]?.path !== "src/Legacy.js") {
    throw new Error("Delete targets must not be rewritten.");
  }
});
