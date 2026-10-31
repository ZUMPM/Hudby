import { getSelectedConnectorDocsContext } from "./connectorDocs.ts";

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
