const TOOL_QUERY_STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "into",
  "this",
  "that",
  "your",
  "you",
  "please",
  "want",
  "need",
  "build",
  "make",
  "app",
  "site",
  "using",
  "use",
  "create",
  "add",
  "update",
  "connect",
  "integrate",
  "integration",
]);

export type ConnectorToolCandidate = {
  connection: {
    provider_name?: string;
    id?: string;
    provider_url?: string;
    permission_mode?: string;
    tool_overrides?: Record<string, string>;
    favicon_url?: string;
  };
  connectionIndex: number;
  tool: {
    name?: string;
    description?: string;
    annotations?: Record<string, unknown>;
    inputSchema?: Record<string, unknown>;
  };
};

// Keep MCP tool selection relevant when a provider exposes more tools than the model
// can accept in one request. No request means preserve the provider's original order.
export function rankConnectorTools(
  candidates: ConnectorToolCandidate[],
  request = "",
): ConnectorToolCandidate[] {
  const tokens = [
    ...new Set(
      String(request || "").toLowerCase().match(/[a-z0-9_-]{3,}/g) || [],
    ),
  ].filter((token) => !TOOL_QUERY_STOPWORDS.has(token));

  return candidates
    .map((candidate, index) => {
      const name = String(candidate.tool?.name || "").toLowerCase();
      const description = String(candidate.tool?.description || "")
        .toLowerCase();
      const provider = String(candidate.connection?.provider_name || "")
        .toLowerCase();
      let score = 0;
      for (const token of tokens) {
        if (name.includes(token)) score += 6;
        if (description.includes(token)) score += 2;
        if (provider.includes(token)) score += 3;
      }
      return { ...candidate, score, originalIndex: index };
    })
    .sort((a, b) => b.score - a.score || a.originalIndex - b.originalIndex)
    .map(({ connection, connectionIndex, tool }) => ({
      connection,
      connectionIndex,
      tool,
    }));
}
