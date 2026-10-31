import { getSelectedConnectorDocsContext } from "./connectorDocs.ts";
import { buildConnectorContext } from "./deepseekTools.ts";

Deno.test("selected App Builder connectors include their official documentation context", async () => {
  const originalFetch = globalThis.fetch;
  const requested: string[] = [];
  try {
    globalThis.fetch = async (input: RequestInfo | URL) => {
      await Promise.resolve();
      const url = String(input);
      requested.push(url);
      if (url === "https://supabase.com/docs/guides/ai-tools/mcp") {
        return new Response(
          '<html><body><h1>Supabase MCP</h1><a href="/docs/guides/database">Database guide</a></body></html>',
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      if (url === "https://supabase.com/llms.txt") {
        return new Response("Not found", {
          status: 404,
          headers: { "content-type": "text/plain" },
        });
      }
      if (url === "https://supabase.com/llms-full.txt") {
        return new Response(
          "# Supabase JavaScript\nUse createClient to initialize the Supabase client.\n[JavaScript reference](/docs/reference/javascript/introduction)",
          { status: 200, headers: { "content-type": "text/markdown" } },
        );
      }
      if (
        url === "https://supabase.com/docs/reference/javascript/introduction"
      ) {
        return new Response(
          "# JavaScript reference\nUse createClient with your project URL and publishable key.",
          { status: 200, headers: { "content-type": "text/markdown" } },
        );
      }
      if (url === "https://supabase.com/docs/guides/database") {
        return new Response(
          "<html><body><h1>Database guide</h1><p>Use row-level security for tenant data.</p></body></html>",
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      throw new Error("Unexpected documentation request: " + url);
    };

    const docs = await getSelectedConnectorDocsContext(
      [{ provider_id: "supabase", provider_name: "Supabase" }],
      "add a Supabase database",
    );
    if (
      !docs.includes("Supabase official documentation") ||
      !docs.includes("row-level security") ||
      !docs.includes("createClient") ||
      !requested.includes("https://supabase.com/docs/guides/database")
    ) {
      throw new Error(
        "Expected official provider docs to be fetched and returned.",
      );
    }

    const noDocs = await getSelectedConnectorDocsContext(
      [{ provider_id: "unknown-provider" }],
      "build an app",
    );
    if (noDocs) {
      throw new Error(
        "Unknown providers must not produce fabricated documentation.",
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("on-demand documentation tools are isolated to App Builder project context", async () => {
  const connection = {
    id: "make-connection",
    user_id: "user-1",
    provider_id: "make",
    provider_name: "Make",
    provider_url: "https://mcp.make.com",
    status: "connected",
    permission_mode: "ask",
    tool_overrides: {},
    tools: [{
      name: "list_scenarios",
      description: "List Make scenarios",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
    }],
  };
  const base44 = {
    asServiceRole: {
      entities: {
        ConnectorConnection: {
          filter: async () => ({ items: [connection] }),
        },
      },
    },
  };
  const builder = await buildConnectorContext(
    base44,
    "user-1",
    ["make-connection"],
    { projectMode: true },
  );
  if (
    !builder.dsTools.some((tool) => tool.function.name === "hudby_read_connector_docs") ||
    builder.toolMap.hudby_read_connector_docs?.kind !== "documentation" ||
    !builder.toolMap.hudby_read_connector_docs?.providers?.[0]?.allowed_origins?.includes("https://developers.make.com")
  ) {
    throw new Error("App Builder project context should include the official docs reader.");
  }
  if (builder.toolMap.mcp0_list_scenarios?.permission_mode !== "ask") {
    throw new Error("A mentioned or merely active connector must not gain project-level permission.");
  }

  const ordinaryChat = await buildConnectorContext(
    base44,
    "user-1",
    ["make-connection"],
  );
  if (ordinaryChat.dsTools.some((tool) => tool.function.name === "hudby_read_connector_docs")) {
    throw new Error("The App Builder docs reader must not leak into ordinary connector chat.");
  }
});

