import {
  fetchConnectorDocsContext,
  fetchConnectorDocsPage,
  getKnowledgeCatalog,
  getWebKnowledgeContext,
} from "./webKnowledge.ts";

Deno.test("engineering knowledge retrieval selects relevant Web3 guidance", () => {
  const context = getWebKnowledgeContext(
    "Build a Web3 DeFi dashboard with wallet connect, token balances and transactions",
    "React + Vite",
    4,
  );
  if (
    !context.includes("### web3") || !context.includes("wagmi.sh") ||
    !context.includes("private key")
  ) {
    throw new Error(
      "Expected Web3 implementation and wallet security guidance.",
    );
  }
});

Deno.test("engineering knowledge retrieval selects secure smart-contract guidance", () => {
  const context = getWebKnowledgeContext(
    "Build a Solidity ERC20 token contract with Foundry tests",
    "Deno",
    4,
  );
  if (
    !context.includes("### smart-contracts") ||
    !context.includes("OpenZeppelin Contracts") ||
    !context.includes("security audit")
  ) {
    throw new Error(
      "Expected secure Solidity, Foundry and audit-boundary guidance.",
    );
  }
});

Deno.test("visual design knowledge encourages expressive composition and coordinated motion", () => {
  const context = getWebKnowledgeContext(
    "Build a premium animated marketing agency website with bold visuals and modern UI/UX",
    "React + Vite + Tailwind",
    4,
  );
  for (
    const phrase of [
      "multiple complementary moments",
      "signature hero",
      "staggered section reveals",
      "navigation and menu transitions",
    ]
  ) {
    if (!context.includes(phrase)) {
      throw new Error(
        "Visual generation guidance is too restrictive or missing: " + phrase,
      );
    }
  }
});

Deno.test("engineering knowledge retrieval includes reduced-motion and responsive guidance", () => {
  const context = getWebKnowledgeContext(
    "Create a highly animated responsive mobile landing page",
    "React + Vite",
    4,
  );
  if (
    !context.includes("### motion") ||
    !context.includes("prefers-reduced-motion") ||
    !context.includes("mobile-first")
  ) {
    throw new Error(
      "Expected animation accessibility and responsive design guidance.",
    );
  }
});

Deno.test("payment guidance includes server verification and webhook safety", () => {
  const context = getWebKnowledgeContext(
    "Add Stripe subscriptions, checkout and webhook fulfillment",
    "React + Vite",
    4,
  );
  if (
    !context.includes("### payments") || !context.includes("signed webhooks") ||
    !context.includes("Stripe webhooks")
  ) {
    throw new Error("Expected secure payment and webhook guidance.");
  }
});

Deno.test("knowledge catalog is bounded and links public documentation", () => {
  const catalog = getKnowledgeCatalog();
  if (
    catalog.length < 8 || catalog.some((entry) =>
      !entry.sources.length ||
      entry.sources.some((source) => !source.url.startsWith("https://"))
    )
  ) {
    throw new Error(
      "Knowledge entries must have public HTTPS documentation sources.",
    );
  }
  for (
    const id of [
      "agent-workflows",
      "testing-quality",
      "backend-integrations",
      "hosting-platforms",
    ]
  ) {
    const entry = catalog.find((item) => item.id === id);
    if (!entry || entry.sources.length < 4) {
      throw new Error("Expected expanded source catalog entry: " + id);
    }
  }
  const agentSources =
    catalog.find((entry) => entry.id === "agent-workflows")?.sources || [];
  if (
    !agentSources.some((source) => source.url.includes("agents.md")) ||
    !agentSources.some((source) =>
      source.url.includes("modelcontextprotocol.io")
    )
  ) {
    throw new Error(
      "Agent workflow knowledge must retain AGENTS.md and MCP specification references.",
    );
  }
  const integrationSources =
    catalog.find((entry) => entry.id === "backend-integrations")?.sources || [];
  if (
    !integrationSources.some((source) =>
      source.url.includes("airtable.com/developers/agents/mcp/other")
    )
  ) {
    throw new Error(
      "Airtable's official MCP documentation must remain in the knowledge catalog.",
    );
  }
  const components = catalog.find((entry) => entry.id === "components");
  if (
    !components?.sources.some((source) =>
      source.url.includes("components.build")
    ) ||
    !components?.sources.some((source) =>
      source.url.includes("once-ui-system/core")
    )
  ) {
    throw new Error(
      "Component knowledge should include the MIT components.build specification and Once UI Core references.",
    );
  }
});

Deno.test("connector documentation retrieval follows relevant same-origin and curated official pages", async () => {
  const originalFetch = globalThis.fetch;
  const requested: string[] = [];
  try {
    globalThis.fetch = async (input: RequestInfo | URL) => {
      await Promise.resolve();
      const url = String(input);
      requested.push(url);
      if (url === "https://docs.example.com/start") {
        return new Response(
          '<html><body><h1>API docs</h1><a href="/guides/payments">Payments guide</a><a href="https://developer.example.com/docs/payments">Official payment API</a><a href="https://attacker.example/steal">External</a></body></html>',
          {
            status: 200,
            headers: { "content-type": "text/html" },
          },
        );
      }
      if (url === "https://docs.example.com/llms.txt") {
        return new Response("Not found", {
          status: 404,
          headers: { "content-type": "text/plain" },
        });
      }
      if (url === "https://docs.example.com/llms-full.txt") {
        return new Response("Not found", {
          status: 404,
          headers: { "content-type": "text/plain" },
        });
      }
      if (url === "https://docs.example.com/guides/payments") {
        return new Response(
          "<html><body><h1>Payment API</h1><p>Use signed webhooks and verify event signatures.</p></body></html>",
          {
            status: 200,
            headers: { "content-type": "text/html" },
          },
        );
      }
      if (url === "https://developer.example.com/docs/payments") {
        return new Response(
          "<html><body><h1>Official payment API</h1><p>Use the provider's checkout API.</p></body></html>",
          {
            status: 200,
            headers: { "content-type": "text/html" },
          },
        );
      }
      throw new Error("Unexpected documentation host or page: " + url);
    };
    const docs = await fetchConnectorDocsContext([{
      name: "Example",
      docs_url: "https://docs.example.com/start",
      allowed_origins: ["https://developer.example.com"],
    }], "add payments webhook integration");
    if (
      !docs.includes("Payment API") || !docs.includes("signed webhooks") ||
      !docs.includes("Official payment API")
    ) {
      throw new Error("Expected relevant provider documentation page content.");
    }
    if (requested.some((url) => url.includes("attacker.example"))) {
      throw new Error(
        "Documentation retrieval must never follow cross-origin links.",
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("connector documentation retrieval supports official Markdown docs", async () => {
  const originalFetch = globalThis.fetch;
  try {
    globalThis.fetch = async (input: RequestInfo | URL) => {
      await Promise.resolve();
      const url = String(input);
      if (url === "https://md.example.com/llms.txt") {
        return new Response(
          "# API docs\\n[Payments reference](/api/payments)",
          {
            status: 200,
            headers: { "content-type": "text/markdown" },
          },
        );
      }
      if (url === "https://md.example.com/llms-full.txt") {
        return new Response("Not found", {
          status: 404,
          headers: { "content-type": "text/plain" },
        });
      }
      if (url === "https://md.example.com/api/payments") {
        return new Response(
          "# Payments API\\nVerify signed webhooks before granting access.",
          {
            status: 200,
            headers: { "content-type": "text/markdown" },
          },
        );
      }
      throw new Error("Unexpected Markdown documentation request: " + url);
    };
    const docs = await fetchConnectorDocsContext([{
      name: "Markdown API",
      docs_url: "https://md.example.com/llms.txt",
    }], "payment webhook");
    if (
      !docs.includes("Payments API") || !docs.includes("Verify signed webhooks")
    ) {
      throw new Error(
        "Expected Markdown documentation pages to be retrieved and included.",
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("on-demand connector docs reader follows official pages and blocks cross-origin URLs", async () => {
  const originalFetch = globalThis.fetch;
  const requested: string[] = [];
  try {
    globalThis.fetch = async (input: RequestInfo | URL) => {
      await Promise.resolve();
      const url = String(input);
      requested.push(url);
      if (url === "https://docs.example.com/reference/auth") {
        return new Response(
          '<html><body><h1>Auth reference</h1><p>Validate the session on the server.</p><a href="/reference/policies">Policies</a></body></html>',
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      if (url === "https://developers.make.com/mcp-server") {
        return new Response(
          "<html><body><h1>Make MCP reference</h1><p>Configure scenarios and tools.</p></body></html>",
          { status: 200, headers: { "content-type": "text/html" } },
        );
      }
      throw new Error("Unexpected docs request: " + url);
    };
    const page = await fetchConnectorDocsPage(
      "https://docs.example.com/start",
      "/reference/auth",
    );
    if (
      !page.includes("Auth reference") ||
      !page.includes("Validate the session on the server") ||
      !page.includes("https://docs.example.com/reference/policies")
    ) {
      throw new Error(
        "Expected the full official docs page and its same-origin links.",
      );
    }
    const crossOriginOfficial = await fetchConnectorDocsPage(
      "https://www.make.com/en/mcp",
      "https://developers.make.com/mcp-server",
      ["https://developers.make.com"],
    );
    if (!crossOriginOfficial.includes("Make MCP reference")) {
      throw new Error(
        "Curated official documentation subdomains should be readable.",
      );
    }
    const blocked = await fetchConnectorDocsPage(
      "https://docs.example.com/start",
      "https://attacker.example/exfil",
    );
    if (
      !blocked.includes("blocked") ||
      requested.some((url) => url.includes("attacker.example"))
    ) {
      throw new Error(
        "The on-demand docs reader must block cross-origin URLs.",
      );
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});
