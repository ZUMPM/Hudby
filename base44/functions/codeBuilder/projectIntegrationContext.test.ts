import {
  buildProjectIntegrationContext,
  validateProjectIntegrationFiles,
} from "./projectIntegrationContext.ts";

Deno.test("Airtable projects use the Hudby server runtime and the published share ID", () => {
  const project = {
    id: "3801a39990ec4633858d696e",
    title: "Hudby",
    active_connectors: ["airtable-connection"],
    integration_config: {
      "airtable-connection": {
        provider_id: "airtable",
        resource_status: "ready",
        resource_id: "appzEoCRevPQrlGBO",
        resource_name: "Hudby",
      },
    },
  };
  const context = buildProjectIntegrationContext(project);
  for (
    const expected of [
      "airtable.submit_form",
      "form_id:",
      "shr...",
      "page_id only when Airtable has returned the exact page id",
      "api.airtable.com",
      "sb_publishable_",
    ]
  ) {
    if (!context.includes(expected)) {
      throw new Error("Missing Airtable runtime instruction: " + expected);
    }
  }
  if (context.includes("AIRTABLE.formPageId")) {
    throw new Error("Do not rely on a nonexistent formPageId property.");
  }
});

Deno.test("Unsupported integrations are not described as provisioned databases", () => {
  const project = {
    id: "project-1",
    active_connectors: ["stripe-connection"],
    integration_config: {
      "stripe-connection": {
        provider_id: "stripe",
        resource_status: "unsupported",
      },
    },
  };
  const context = buildProjectIntegrationContext(project);
  if (!context.includes("attached for feature-specific actions")) {
    throw new Error(
      "Stripe should be described as an attached merchant account.",
    );
  }
  if (context.includes("new Stripe database")) {
    throw new Error("Stripe must not be described as a database.");
  }
});

Deno.test("Only selected project connectors are included in integration context", () => {
  const project = {
    id: "project-1",
    active_connectors: ["airtable-connection", "neon-connection"],
    integration_config: {
      "airtable-connection": {
        provider_id: "airtable",
        resource_status: "ready",
        resource_id: "appzEoCRevPQrlGBO",
      },
      "neon-connection": {
        provider_id: "neon",
        resource_status: "ready",
        resource_id: "neon-project-1",
      },
    },
  };
  const context = buildProjectIntegrationContext(project, ["neon-connection"]);
  if (context.includes("Airtable")) {
    throw new Error(
      "An unselected integration must not enter the project context.",
    );
  }
  if (!context.includes("Neon")) {
    throw new Error("The selected Neon integration should be included.");
  }
});

Deno.test("An empty explicit connector list falls back to saved project integrations", () => {
  const project = {
    id: "project-1",
    active_connectors: ["airtable-connection"],
    integration_config: {
      "airtable-connection": {
        provider_id: "airtable",
        resource_status: "ready",
        resource_id: "appzEoCRevPQrlGBO",
      },
    },
  };
  const context = buildProjectIntegrationContext(project, []);
  if (!context.includes("Airtable")) {
    throw new Error(
      "Saved project integrations should remain available when the caller passes an empty list.",
    );
  }
});

Deno.test("Airtable integration validation rejects browser API endpoints and stale formPageId usage", () => {
  const project = {
    id: "project-1",
    active_connectors: ["airtable-connection"],
    integration_config: {
      "airtable-connection": {
        provider_id: "airtable",
        resource_status: "ready",
        resource_id: "appzEoCRevPQrlGBO",
      },
    },
  };
  const result = validateProjectIntegrationFiles([
    {
      path: "src/lib/registerSubmission.js",
      content: "const endpoint = 'https://api.airtable.com/v0/forms/submit';",
    },
    {
      path: "src/config/airtable.js",
      content: "export const pageId = AIRTABLE.formPageId;",
    },
  ], project);
  if (result.valid || result.invalidPaths.length !== 2) {
    throw new Error(
      "Unsupported browser-side Airtable integrations must be rejected before deploy.",
    );
  }
});

Deno.test("Airtable integration validation accepts the Hudby runtime route", () => {
  const project = {
    id: "project-1",
    active_connectors: ["airtable-connection"],
    integration_config: {
      "airtable-connection": {
        provider_id: "airtable",
        resource_status: "ready",
        resource_id: "appzEoCRevPQrlGBO",
      },
    },
  };
  const result = validateProjectIntegrationFiles([
    {
      path: "src/lib/registerSubmission.js",
      content:
        "fetch('https://vtbxidqshrkbeewpqeaq.supabase.co/functions/v1/projectIntegrationRuntime?project_id=project-1', { body: JSON.stringify({ action: 'airtable.submit_form', form_id: 'shr12345678901234' }) });",
    },
  ], project);
  if (!result.valid) throw new Error(result.message);
});

Deno.test("Supabase app projects retrieve only their publishable client configuration", () => {
  const project = {
    id: "project-1",
    active_connectors: ["supabase-connection"],
    integration_config: {
      "supabase-connection": {
        provider_id: "supabase",
        resource_status: "ready",
        resource_id: "project-ref",
      },
    },
  };
  const context = buildProjectIntegrationContext(project);
  if (
    !context.includes("get_project_url") ||
    !context.includes("get_publishable_keys")
  ) {
    throw new Error(
      "The builder should retrieve the project URL and publishable key from Supabase MCP.",
    );
  }
  if (
    !context.includes("Row Level Security") || !context.includes("service-role")
  ) {
    throw new Error(
      "Supabase client setup must require RLS and forbid service-role keys in browser code.",
    );
  }
});
