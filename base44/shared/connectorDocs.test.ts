import { CATALOG as FRONTEND_CATALOG } from "../../src/lib/connectorCatalog.js";
import { getProviderById } from "./connectorCatalog.ts";
import {
  createConnectorDocsTool,
  getSelectedConnectorDocsContext,
  getSelectedConnectorDocsSources,
} from "./connectorDocs.ts";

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

Deno.test("on-demand documentation tools are isolated to App Builder project context", () => {
  const providers = getSelectedConnectorDocsSources([
    { provider_id: "make", provider_name: "Make" },
    { provider_id: "make", provider_name: "Make secondary account" },
  ]);
  if (providers.length !== 1) {
    throw new Error(
      "Documentation sources should be deduplicated per provider.",
    );
  }
  const projectTool = createConnectorDocsTool(true, providers);
  if (
    !projectTool ||
    projectTool.name !== "hudby_read_connector_docs" ||
    projectTool.info.kind !== "documentation" ||
    !projectTool.info.providers[0].allowed_origins.includes(
      "https://developers.make.com",
    )
  ) {
    throw new Error(
      "App Builder project context should include the curated official docs reader.",
    );
  }
  if (createConnectorDocsTool(false, providers) !== null) {
    throw new Error(
      "The App Builder docs reader must not leak into ordinary connector chat.",
    );
  }
  if (createConnectorDocsTool(true, []) !== null) {
    throw new Error(
      "The docs reader should not exist when no selected provider has documentation.",
    );
  }
});

Deno.test("suggested infrastructure providers expose storage and current official MCP endpoints", () => {
  const backendSupabase = getProviderById("supabase");
  const frontendSupabase = FRONTEND_CATALOG.find((provider) =>
    provider.id === "supabase"
  );
  for (
    const [label, provider] of [["backend", backendSupabase], [
      "frontend",
      frontendSupabase,
    ]] as const
  ) {
    const url = new URL(provider?.mcp_url || "");
    const features = new Set(
      (url.searchParams.get("features") || "").split(","),
    );
    if (
      url.origin !== "https://mcp.supabase.com" || !features.has("functions") ||
      !features.has("storage")
    ) {
      throw new Error(
        "Supabase " + label +
          " catalog must enable the official Functions and Storage feature groups.",
      );
    }
  }

  const backendPayPal = getProviderById("paypal");
  const frontendPayPal = FRONTEND_CATALOG.find((provider) =>
    provider.id === "paypal"
  );
  for (
    const [label, provider] of [["backend", backendPayPal], [
      "frontend",
      frontendPayPal,
    ]] as const
  ) {
    if (provider?.mcp_url !== "https://mcp.paypal.com/http") {
      throw new Error(
        "PayPal " + label +
          " catalog must use the official Streamable HTTP endpoint.",
      );
    }
  }
});
