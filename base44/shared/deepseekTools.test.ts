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
      if (
        url === "https://supabase.com/llms.txt" ||
        url === "https://supabase.com/llms-full.txt"
      ) {
        return new Response("Not found", {
          status: 404,
          headers: { "content-type": "text/plain" },
        });
      }
      if (url === "https://supabase.com/docs/guides/database") {
        return new Response(
          '<html><body><h1>Database guide</h1><p>Use row-level security for tenant data.</p></body></html>',
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      throw new Error("Unexpected documentation request: " + url);
    };

    const connection = {
      id: "connection-supabase",
      provider_id: "supabase",
      provider_name: "Supabase",
      provider_url: "https://mcp.supabase.com/mcp",
      tools: [{
        name: "list_projects",
        description: "List Supabase projects",
        inputSchema: { type: "object", properties: {} },
      }],
      permission_mode: "ask",
      tool_overrides: {},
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

    const result = await buildConnectorContext(
      base44,
      "test-user",
      ["connection-supabase"],
      { includeDocumentation: true, request: "add a Supabase database", projectMode: true },
    );

    if (
      !result.context.includes("PROJECT CONNECTORS") ||
      !result.documentation.includes("Supabase official documentation") ||
      !result.documentation.includes("row-level security") ||
      !requested.includes("https://supabase.com/docs/guides/database")
    ) {
      throw new Error("Expected official provider docs to be fetched and returned with connector tools.");
    }

    const generic = await buildConnectorContext(
      base44,
      "test-user",
      ["connection-supabase"],
    );
    if (
      !generic.context.includes("The user has connected these services") ||
      generic.context.includes("PROJECT CONNECTORS")
    ) {
      throw new Error("Shared chat and Code mode must not receive App Builder-only project instructions.");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
