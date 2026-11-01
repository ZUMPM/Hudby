import { rankConnectorTools } from "./connectorToolRanking.ts";

Deno.test("MCP tool ranking prioritizes actions relevant to the App Builder task", () => {
  const candidates = [
    {
      connection: { provider_name: "Supabase" },
      connectionIndex: 0,
      tool: { name: "list_projects", description: "List Supabase projects" },
    },
    {
      connection: { provider_name: "Stripe" },
      connectionIndex: 1,
      tool: {
        name: "create_checkout_session",
        description: "Create a payment checkout session",
      },
    },
    {
      connection: { provider_name: "Supabase" },
      connectionIndex: 0,
      tool: { name: "create_table", description: "Create a database table" },
    },
  ];

  const ranked = rankConnectorTools(
    candidates,
    "Create a Supabase database table and a Stripe checkout session",
  );
  const firstTwo = ranked.slice(0, 2).map((item) => item.tool.name);
  if (
    !firstTwo.includes("create_table") ||
    !firstTwo.includes("create_checkout_session")
  ) {
    throw new Error(
      "Relevant tools from multiple selected providers should outrank unrelated tools.",
    );
  }
});

Deno.test("MCP tool ranking preserves original provider order without task context", () => {
  const candidates = [
    {
      connection: { provider_name: "First" },
      connectionIndex: 0,
      tool: { name: "first_tool" },
    },
    {
      connection: { provider_name: "Second" },
      connectionIndex: 1,
      tool: { name: "second_tool" },
    },
  ];
  const ranked = rankConnectorTools(candidates);
  if (
    ranked[0]?.tool.name !== "first_tool" ||
    ranked[1]?.tool.name !== "second_tool"
  ) {
    throw new Error(
      "Tool order should remain stable when no request is supplied.",
    );
  }
});
