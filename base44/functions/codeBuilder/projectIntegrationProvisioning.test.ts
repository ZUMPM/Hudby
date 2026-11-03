import {
  isProvisioningToolAllowed,
  normalizeProvisionToolName,
} from "./projectIntegrationProvisioning.ts";
import { isProjectAutoApprovedTool } from "../../shared/connectorPermissions.ts";

Deno.test("provisioning normalizes camel-case provider tool names", () => {
  if (
    normalizeProvisionToolName("projects.createAndConnect") !==
      "projects_create_and_connect"
  ) {
    throw new Error("Provider tool names should normalize consistently.");
  }
});

Deno.test("provisioning exposes only safe container creation tools", () => {
  if (!isProvisioningToolAllowed("create_base", undefined, "create")) {
    throw new Error(
      "Airtable base creation should be available in create mode.",
    );
  }
  if (!isProvisioningToolAllowed("create_project", undefined, "create")) {
    throw new Error(
      "Database project creation should be available in create mode.",
    );
  }
  if (
    !isProvisioningToolAllowed(
      "create_and_connect_projects",
      undefined,
      "create",
    )
  ) {
    throw new Error(
      "Neon project creation should be available for explicit approval.",
    );
  }
  if (!isProvisioningToolAllowed("projects.create", undefined, "create")) {
    throw new Error(
      "Provider-style projects.create tools should be available.",
    );
  }
  if (isProvisioningToolAllowed("create_project", undefined, "existing")) {
    throw new Error("Existing mode must never expose create tools.");
  }
  if (isProvisioningToolAllowed("create_customer", undefined, "create")) {
    throw new Error("Provisioning must not create unrelated business objects.");
  }
  if (isProvisioningToolAllowed("execute", undefined, "create")) {
    throw new Error(
      "Generic execution tools must not be exposed to provisioning.",
    );
  }
});

Deno.test("project-scoped database configuration read tools remain available", () => {
  if (!isProvisioningToolAllowed("get_project_url", undefined, "create")) {
    throw new Error("Supabase project URL lookup should be available.");
  }
  if (!isProvisioningToolAllowed("get_publishable_keys", undefined, "create")) {
    throw new Error("Supabase publishable key lookup should be available.");
  }
  if (!isProvisioningToolAllowed("list_workspaces", undefined, "create")) {
    throw new Error(
      "Airtable workspace discovery should be available for automatic provisioning.",
    );
  }
  for (
    const name of [
      "create_scenario",
      "scenarios_create",
      "create_zap",
      "workflows_create",
      "create_automation",
    ]
  ) {
    if (!isProvisioningToolAllowed(name, undefined, "create")) {
      throw new Error(
        "Draft automation resource creation should be available: " + name,
      );
    }
  }
  if (!isProvisioningToolAllowed("create_workspace", undefined, "create")) {
    throw new Error(
      "Provider-supported app workspace creation should be available.",
    );
  }
});

Deno.test("provisioning excludes credential tools but allows provider docs", () => {
  if (isProvisioningToolAllowed("list_api_keys", undefined, "create")) {
    throw new Error("API key listing must be excluded from provisioning.");
  }
  if (isProvisioningToolAllowed("get_connection_string", undefined, "create")) {
    throw new Error("Connection strings must not be exposed to provisioning.");
  }
  if (
    !isProvisioningToolAllowed(
      "hudby_read_connector_docs",
      "documentation",
      "existing",
    )
  ) {
    throw new Error(
      "The selected provider's official docs reader should remain available.",
    );
  }
});

Deno.test("financial confirmations and provider-required approvals stay gated", () => {
  if (isProjectAutoApprovedTool({ name: "confirm_cost" })) {
    throw new Error("Cost confirmation must never be auto-approved.");
  }
  if (
    isProjectAutoApprovedTool({
      name: "create_and_connect_projects",
      annotations: { "neon/requiresApproval": true },
    })
  ) {
    throw new Error(
      "Neon tools marked as requiring approval must trigger the permission flow.",
    );
  }
  if (!isProjectAutoApprovedTool({ name: "create_base" })) {
    throw new Error(
      "A user-selected Airtable base creation action should be project-approved.",
    );
  }
});
