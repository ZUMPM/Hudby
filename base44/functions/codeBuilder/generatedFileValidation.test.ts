import {
  normalizePendingImportTargets,
  validateGeneratedFile,
  validateLocalImports,
} from "./generatedFileValidation.ts";

Deno.test("missing Airtable imports are caught before deployment", () => {
  const result = validateLocalImports(
    [{
      path: "src/config/airtable.js",
      content: `import { getFormSchema } from './airtableFormSchema.js';
export const AIRTABLE = {};`,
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
        content: `import { getFormSchema } from './airtableFormSchema.js';
export const AIRTABLE = {};`,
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
    throw new Error("A TSX utility import should resolve to a TS file.");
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

Deno.test("malformed duplicate JSX opening bracket is caught before preview", () => {
  const result = validateGeneratedFile(
    "src/App.tsx",
    'function App() { return (<section>\\n  <     <p className="title">Hello</p>\\n</section>); }',
  );
  if (result.valid) {
    throw new Error(
      "An extra opening angle bracket before a JSX tag must be rejected.",
    );
  }
  if (!result.message.includes("Malformed JSX")) {
    throw new Error(
      "The malformed JSX diagnostic should identify the parser issue.",
    );
  }
});

Deno.test("normal nested JSX remains valid", () => {
  const result = validateGeneratedFile(
    "src/App.tsx",
    'function App() { return (<section>\\n  <p className="title">Hello</p>\\n</section>); }',
  );
  if (!result.valid) throw new Error(result.message);
});

Deno.test("JSX validator ignores angle brackets inside strings and comments", () => {
  const result = validateGeneratedFile(
    "src/App.tsx",
    'const example = "<     <p>"; // <     <p>\\nfunction App() { return <p>ok</p>; }',
  );
  if (!result.valid) throw new Error(result.message);
});

Deno.test("malformed JSX weekday tag from real workspace is rejected before preview", () => {
  const result = validateGeneratedFile(
    "src/components/BookingFlow.tsx",
    `function Calendar() {
      return (
        <section>
          {WEEKDAYID="calendar-weekdays" aria-hidden="true">
            {WEEKDAYS.map((day) => <span key={day}>{day}</span>)}
          </div>
        </section>
      );
    }`,
  );
  if (result.valid) {
    throw new Error(
      "The malformed weekday JSX fragment must not be checkpointed.",
    );
  }
  if (!result.message.includes("Malformed JSX")) {
    throw new Error("The diagnostic must identify malformed JSX.");
  }
});


Deno.test("opening Markdown fence in generated CSS is rejected before preview", () => {
  const result = validateGeneratedFile(
    "src/styles.css",
    "\x60\x60\x60css\\n@import url(\\\"https://fonts.googleapis.com/css2?family=Inter\\\");\\n:root { color-scheme: dark; }",
  );
  if (result.valid) {
    throw new Error("A stylesheet beginning with a Markdown fence must be rejected.");
  }
  if (!result.message.includes("Markdown code fence")) {
    throw new Error("The diagnostic should identify the Markdown fence.");
  }
});

Deno.test("normal CSS without Markdown fences remains valid", () => {
  const result = validateGeneratedFile(
    "src/styles.css",
    ":root { color-scheme: dark; }\nbody { margin: 0; }",
  );
  if (!result.valid) throw new Error(result.message);
});
