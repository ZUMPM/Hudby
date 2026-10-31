import { getWebKnowledgeContext, getKnowledgeCatalog } from "./webKnowledge.ts";

Deno.test("engineering knowledge retrieval selects relevant Web3 guidance", () => {
  const context = getWebKnowledgeContext("Build a Web3 DeFi dashboard with wallet connect, token balances and transactions", "React + Vite", 4);
  if (!context.includes("### web3") || !context.includes("wagmi.sh") || !context.includes("private key")) {
    throw new Error("Expected Web3 implementation and wallet security guidance.");
  }
});

Deno.test("engineering knowledge retrieval includes reduced-motion and responsive guidance", () => {
  const context = getWebKnowledgeContext("Create a highly animated responsive mobile landing page", "React + Vite", 4);
  if (!context.includes("### motion") || !context.includes("prefers-reduced-motion") || !context.includes("mobile-first")) {
    throw new Error("Expected animation accessibility and responsive design guidance.");
  }
});

Deno.test("payment guidance includes server verification and webhook safety", () => {
  const context = getWebKnowledgeContext("Add Stripe subscriptions, checkout and webhook fulfillment", "React + Vite", 4);
  if (!context.includes("### payments") || !context.includes("signed webhooks") || !context.includes("Stripe webhooks")) {
    throw new Error("Expected secure payment and webhook guidance.");
  }
});

Deno.test("knowledge catalog is bounded and links public documentation", () => {
  const catalog = getKnowledgeCatalog();
  if (catalog.length < 8 || catalog.some((entry) => !entry.sources.length || entry.sources.some((source) => !source.url.startsWith("https://")))) {
    throw new Error("Knowledge entries must have public HTTPS documentation sources.");
  }
});
