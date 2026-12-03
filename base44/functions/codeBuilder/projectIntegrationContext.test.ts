import {
  buildProjectIntegrationContext,
  validateProjectIntegrationFiles,
} from "./projectIntegrationContext.ts";

const project = {
  id: "project-1",
  title: "Execution Desk",
  active_connectors: ["supabase-connection"],
  integration_config: {
    "supabase-connection": {
      provider_id: "supabase",
      resource_status: "ready",
      resource_id: "abcdefghijklmnopqrst",
      resource_name: "Execution Desk Dev",
    },
  },
};

Deno.test("Supabase context is project-scoped and retrieves only public browser configuration", () => {
  const context = buildProjectIntegrationContext(project);
  for (
    const expected of [
      "project_ref: abcdefghijklmnopqrst",
      "VITE_SUPABASE_URL",
      "VITE_SUPABASE_PUBLISHABLE_KEY",
      "VITE_SUPABASE_ANON_KEY",
      "RLS",
      "service-role",
      "development/testing",
      "features=docs,database,debugging,development,functions,storage",
    ]
  ) {
    if (!context.includes(expected)) {
      throw new Error("Missing Supabase safeguard: " + expected);
    }
  }
  if (context.includes("features=docs,account")) {
    throw new Error(
      "App implementation must not receive account-wide Supabase tools.",
    );
  }
});

Deno.test("Non-Supabase integrations are ignored even when old projects still contain them", () => {
  const legacyProject = {
    id: "project-legacy",
    active_connectors: [
      "airtable-connection",
      "neon-connection",
      "stripe-connection",
    ],
    integration_config: {
      "airtable-connection": {
        provider_id: "airtable",
        resource_status: "ready",
        resource_id: "app1234567890",
      },
      "neon-connection": {
        provider_id: "neon",
        resource_status: "ready",
        resource_id: "neon1234567890",
      },
      "stripe-connection": {
        provider_id: "stripe",
        resource_status: "unsupported",
      },
    },
  };
  const context = buildProjectIntegrationContext(legacyProject);
  if (context) {
    throw new Error(
      "Legacy non-Supabase integrations must not enter App Builder context.",
    );
  }
});

Deno.test("An explicit Supabase selection excludes other saved connectors", () => {
  const mixed = {
    ...project,
    active_connectors: ["supabase-connection", "airtable-connection"],
    integration_config: {
      ...project.integration_config,
      "airtable-connection": {
        provider_id: "airtable",
        resource_status: "ready",
        resource_id: "app1234567890",
      },
    },
  };
  const context = buildProjectIntegrationContext(mixed, [
    "supabase-connection",
  ]);
  if (!context.includes("Supabase") || context.includes("Airtable")) {
    throw new Error("Only the selected Supabase project should be included.");
  }
});

Deno.test("An empty connector list falls back to saved Supabase project settings", () => {
  const context = buildProjectIntegrationContext(project, []);
  if (!context.includes("project_ref: abcdefghijklmnopqrst")) {
    throw new Error("Saved Supabase project settings should remain available.");
  }
});

Deno.test("Supabase project context refuses invalid project references", () => {
  const invalid = {
    ...project,
    integration_config: {
      "supabase-connection": {
        provider_id: "supabase",
        resource_status: "ready",
        resource_id: "https://example.supabase.co",
      },
    },
  };
  const context = buildProjectIntegrationContext(invalid);
  if (
    !context.includes("not ready yet") ||
    context.includes("project_ref=https://")
  ) {
    throw new Error(
      "A URL must never be used as a Supabase project reference.",
    );
  }
});

Deno.test("Browser validation rejects secret credentials and database connection strings", () => {
  const result = validateProjectIntegrationFiles([
    {
      path: "src/lib/supabase.js",
      content: 'const key = "sb_secret_123456789012345";',
    },
    {
      path: "src/config/database.ts",
      content:
        'const url = "postgresql://admin:password@db.example.com/postgres";',
    },
    {
      path: "src/lib/auth.ts",
      content: "const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;",
    },
  ], project);
  if (result.valid || result.invalidPaths.length !== 2) {
    throw new Error(
      "Expected exactly the secret-key and database-URL files to be rejected; got " +
        JSON.stringify(result),
    );
  }
});

Deno.test("Browser validation rejects a service-role JWT payload", () => {
  const header = btoa(JSON.stringify({ alg: "HS256", typ: "JWT" })).replace(
    /=/g,
    "",
  );
  const payload = btoa(
    JSON.stringify({ role: "service_role", iss: "supabase" }),
  ).replace(/=/g, "");
  const token = header + "." + payload + ".signaturevalue123456789";
  const result = validateProjectIntegrationFiles([
    {
      path: "src/lib/supabaseClient.ts",
      content: 'const key = "' + token + '";',
    },
  ], project);
  if (result.valid) {
    throw new Error("A service-role JWT must never ship in browser code.");
  }
});

Deno.test("Separate production project settings are never embedded in generated source context", () => {
  const productionProject = {
    ...project,
    integration_config: {
      "supabase-connection": {
        ...project.integration_config["supabase-connection"],
        production_project_url: "https://production-ref.supabase.co",
        production_publishable_key: "sb_publishable_12345678901234567890",
      },
    },
  };
  const context = buildProjectIntegrationContext(productionProject);
  if (
    !context.includes("VITE_SUPABASE_URL") ||
    !context.includes("VITE_SUPABASE_PUBLISHABLE_KEY") ||
    context.includes("https://production-ref.supabase.co") ||
    context.includes("sb_publishable_12345678901234567890")
  ) {
    throw new Error(
      "Production configuration must be referenced through environment variables, never embedded in generated source context.",
    );
  }
  if (
    !context.includes("project_ref: abcdefghijklmnopqrst") ||
    context.includes("project_ref=production-ref")
  ) {
    throw new Error("MCP must remain scoped to the development project.");
  }
});

Deno.test("Secret keys are never treated as production publishable configuration", () => {
  const unsafeProject = {
    ...project,
    integration_config: {
      "supabase-connection": {
        ...project.integration_config["supabase-connection"],
        production_project_url: "https://production-ref.supabase.co",
        production_publishable_key: "sb_secret_12345678901234567890",
      },
    },
  };
  const context = buildProjectIntegrationContext(unsafeProject);
  if (context.includes("sb_secret_")) {
    throw new Error(
      "A Supabase secret key must never enter the generated app context.",
    );
  }
  if (!context.includes("No production project is configured yet")) {
    throw new Error(
      "Unsafe production key should be rejected as incomplete configuration.",
    );
  }
});
