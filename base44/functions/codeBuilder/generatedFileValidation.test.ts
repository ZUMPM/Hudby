import {
  normalizePendingImportTargets,
  validateLocalImports,
} from "./generatedFileValidation.ts";

Deno.test(
  "generated import validation catches a missing Airtable helper before deployment",
  () => {
    const result = validateLocalImports(
      [{
        path: "src/config/airtable.js",
        content:
          "import { getFormSchema } from './airtableFormSchema.js';\\nexport const AIRTABLE = {};",
      }],
      ["src/config/airtable.js"],
    );
    if (result.valid) {
      throw new Error(
        "A missing local Airtable dependency must be caught before the hosting build.",
      );
    }
    if (!result.message.includes("airtableFormSchema.js")) {
      throw new Error("The missing import should be identified by path.");
    }
  },
);

Deno.test(
  "generated import validation accepts a dependency created in the same task",
  () => {
    const result = validateLocalImports(
      [
        {
          path: "src/config/airtable.js",
          content:
            "import { getFormSchema } from './airtableFormSchema.js';\\nexport const AIRTABLE = {};",
        },
        {
          path: "src/config/airtableFormSchema.js",
          content: "export function getFormSchema() { return {}; }",
        },
      ],
      ["src/config/airtable.js", "src/config/airtableFormSchema.js"],
    );
    if (!result.valid) throw new Error(result.message);
  },
);

Deno.test(
  "generated import validation resolves alias imports and index files",
  () => {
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
  },
);

Deno.test(
  "missing TypeScript page imports queue TSX files",
  () => {
    const result = validateLocalImports(
      [{
        path: "src/App.tsx",
        content: 'import { DashboardPage } from "@/pages/DashboardPage";',
      }],
      ["src/App.tsx"],
    );
    if (result.missing[0]?.resolvedPath !== "src/pages/DashboardPage.tsx") {
      throw new Error(
        "A missing page component imported from TSX should be queued as a TSX file.",
      );
    }
  },
);

Deno.test(
  "missing TypeScript utility imports queue TS files",
  () => {
    const result = validateLocalImports(
      [{
        path: "src/App.tsx",
        content: 'import { cn } from "@/lib/utils";',
      }],
      ["src/App.tsx"],
    );
    if (result.missing[0]?.resolvedPath !== "src/lib/utils.ts") {
      throw new Error(
        "A missing lower-case utility imported from TSX should be queued as a TS file.",
      );
    }
  },
);

Deno.test(
  "legacy pending import targets are upgraded to TypeScript extensions",
  () => {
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
  },
);
