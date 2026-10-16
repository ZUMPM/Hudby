// Documentation navigation structure + search index.
// Each item maps to a route at /docs/<slug> rendered by a page component.

export const docsNav = [
  {
    category: "Getting Started",
    items: [
      { slug: "getting-started", title: "Introduction", description: "What Hudby is and how to get started in minutes." },
    ],
  },
  {
    category: "Core Features",
    items: [
      { slug: "chat", title: "Chat", description: "Conversations, model selection, connectors, voice, and history." },
      { slug: "bots", title: "Bots", description: "Create custom AI personas with knowledge, tools, and style." },
      { slug: "code", title: "Code Builder", description: "Build, deploy, and iterate on web apps with AI." },
    ],
  },
  {
    category: "Integrations",
    items: [
      { slug: "connectors", title: "Connectors", description: "Connect external services via the Model Context Protocol." },
      { slug: "api", title: "API Reference", description: "Use Hudby programmatically with OpenAI and Anthropic-compatible endpoints." },
    ],
  },
  {
    category: "Account",
    items: [
      { slug: "settings", title: "Settings", description: "Profile, theme, language, notifications, and account management." },
      { slug: "billing", title: "Billing & Credits", description: "How credits work, topping up, and transaction history." },
      { slug: "affiliate", title: "Affiliate Program", description: "Earn 50% recurring commission on every referral." },
    ],
  },
  {
    category: "Our Approach",
    items: [
      { slug: "ai-efficiency", title: "AI Efficiency", description: "Why Hudby chooses smarter, more efficient AI — less compute, lower cost, smaller footprint." },
    ],
  },
  {
    category: "Reference",
    items: [
      { slug: "models", title: "Models", description: "Hudby's Flash and Pro models, pricing, efficiency, and choosing the right one." },
      { slug: "troubleshooting", title: "Troubleshooting", description: "Common issues, error guides, and frequently asked questions." },
    ],
  },
];

// Flat list for search and prev/next navigation.
export const allDocs = docsNav.flatMap((cat) =>
  cat.items.map((item) => ({ ...item, category: cat.category }))
);

export function getDoc(slug) {
  return allDocs.find((d) => d.slug === slug);
}

export function getAdjacent(slug) {
  const idx = allDocs.findIndex((d) => d.slug === slug);
  return {
    prev: idx > 0 ? allDocs[idx - 1] : null,
    next: idx >= 0 && idx < allDocs.length - 1 ? allDocs[idx + 1] : null,
  };
}