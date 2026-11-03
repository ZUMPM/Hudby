import { validateLocalImports } from "./generatedFileValidation.ts";

Deno.test("generated import validation catches a missing Airtable helper before deployment", () => {
  const result = validateLocalImports(
    [{
      path: "src/config/airtable.js",
      content:
        "import { getFormSchema } from './airtableFormSchema.js';\nexport const AIRTABLE = {};",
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
});

Deno.test("generated import validation accepts a dependency created in the same task", () => {
  const result = validateLocalImports(
    [
      {
        path: "src/config/airtable.js",
        content:
          "import { getFormSchema } from './airtableFormSchema.js';\nexport const AIRTABLE = {};",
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

Deno.test("generated import validation resolves alias imports and index files", () => {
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
