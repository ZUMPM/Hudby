import {
  isProvisioningToolAllowed,
  normalizeProvisionToolName,
  parseConfirmationId,
  parseCost,
  parseOrganizations,
  unwrapMcpPayload,
} from "./projectIntegrationProvisioning.ts";

Deno.test("Supabase provisioning normalizes provider tool names without changing letters", () => {
  for (
    const [input, expected] of [
      ["getProjectURL", "get_project_url"],
      ["list_organizations", "list_organizations"],
      ["confirm_cost", "confirm_cost"],
    ]
  ) {
    if (normalizeProvisionToolName(input) !== expected) {
      throw new Error("Supabase tool name normalized incorrectly: " + input);
    }
  }
});

Deno.test("Supabase provisioning exposes only project creation and safe account reads", () => {
  for (
    const name of [
      "list_organizations",
      "list_projects",
      "list_regions",
      "get_project",
      "get_project_url",
      "get_publishable_keys",
      "get_cost",
      "get_project_cost",
      "get_project_cost_estimate",
      "get_organization",
      "get_region",
    ]
  ) {
    if (!isProvisioningToolAllowed(name, undefined, "create")) {
      throw new Error(
        "Required Supabase provisioning tool was blocked: " + name,
      );
    }
  }
  if (!isProvisioningToolAllowed("create_project", undefined, "create")) {
    throw new Error(
      "Supabase project creation should be available in create mode.",
    );
  }
  if (isProvisioningToolAllowed("create_project", undefined, "existing")) {
    throw new Error("Existing mode must never expose project creation.");
  }
});

Deno.test("Provisioning rejects unrelated provider resources and business objects", () => {
  for (
    const name of [
      "create_base",
      "create_workspace",
      "create_and_connect_projects",
      "create_customer",
      "create_scenario",
      "create_zap",
      "create_payment_intent",
      "execute",
      "list_workspaces",
    ]
  ) {
    if (isProvisioningToolAllowed(name, undefined, "create")) {
      throw new Error("Non-Supabase provisioning tool was allowed: " + name);
    }
  }
});

Deno.test("Provisioning excludes credential tools and preserves the official docs reader", () => {
  for (
    const name of ["list_api_keys", "get_connection_string", "get_access_token"]
  ) {
    if (isProvisioningToolAllowed(name, undefined, "create")) {
      throw new Error("Credential tool must be excluded: " + name);
    }
  }
  if (
    !isProvisioningToolAllowed(
      "hudby_read_connector_docs",
      "documentation",
      "create",
    )
  ) {
    throw new Error(
      "The official Supabase documentation reader should remain available.",
    );
  }
});

Deno.test("Cost confirmation is exposed only in create mode and is never auto-approved", () => {
  if (!isProvisioningToolAllowed("confirm_cost", undefined, "create")) {
    throw new Error(
      "Supabase cost confirmation should be available behind approval.",
    );
  }
  if (isProvisioningToolAllowed("confirm_cost", undefined, "existing")) {
    throw new Error("Existing mode must not expose cost confirmation.");
  }
});

Deno.test("Supabase provisioning parses organization, cost and confirmation MCP payloads", () => {
  const organizations = parseOrganizations(unwrapMcpPayload({
    content: [{
      type: "text",
      text: JSON.stringify([{ id: "org_1234567890", name: "Example Org" }]),
    }],
  }));
  if (organizations.length !== 1 || organizations[0].id !== "org_1234567890") {
    throw new Error("Supabase organization list was not parsed.");
  }
  const cost = parseCost(unwrapMcpPayload({
    content: [{
      type: "text",
      text: JSON.stringify({ amount: 0, recurrence: "monthly" }),
    }],
  }));
  if (!cost || cost.amount !== 0 || cost.recurrence !== "monthly") {
    throw new Error("Zero-cost Supabase quote was not parsed.");
  }
  const confirmationId = parseConfirmationId(unwrapMcpPayload({
    content: [{
      type: "text",
      text: JSON.stringify({ confirmation_id: "cost-confirmation-123" }),
    }],
  }));
  if (confirmationId !== "cost-confirmation-123") {
    throw new Error("Supabase cost confirmation ID was not parsed.");
  }
});

Deno.test("Supabase cost parsing accepts a zero-valued cost field", () => {
  const cost = parseCost({ cost: 0, recurrence: "monthly" });
  if (!cost || cost.amount !== 0) {
    throw new Error("Zero cost must remain a valid numeric quote.");
  }
});
