import {
  estimateOpenRouterInputTokens,
  getOpenRouterOutputBudget,
  getReasoningRetryMaxTokens,
} from "./openRouterContext.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) throw new Error(message);
}

function assertEquals<T>(actual: T, expected: T, message: string): void {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${expected}, got ${actual}`);
  }
}

Deno.test("OpenRouter input estimate includes messages and tool schemas", () => {
  const payload = {
    messages: [{ role: "user", content: "x".repeat(2_200) }],
    tools: [{
      type: "function",
      function: { name: "search", parameters: { type: "object" } },
    }],
  };
  const estimate = estimateOpenRouterInputTokens(payload);
  assert(estimate >= 1_000, "Input estimate should include message content");
  assert(
    estimate > estimateOpenRouterInputTokens({
      messages: payload.messages,
      tools: [],
    }),
    "Tool schemas should contribute to the estimate",
  );
});


Deno.test("OpenRouter input estimate excludes base64 PDF payloads and budgets parsed content", () => {
  const payload: {
    messages: Array<{ role: string; content: unknown; annotations?: unknown[] }>;
    tools: unknown[];
  } = {
    messages: [{
      role: "user",
      content: [
        { type: "text", text: "Summarize this document" },
        { type: "file", file: { filename: "report.pdf", file_data: "data:application/pdf;base64," + "A".repeat(2_000_000) } },
      ],
    }],
    tools: [],
  };
  const estimate = estimateOpenRouterInputTokens(payload);
  assert(estimate < 30_000, "Base64 bytes must not be mistaken for model tokens");
  assert(estimate > 24_000, "Parsed PDF content should receive a conservative token allowance");
  payload.messages[0].annotations = [{
    type: "file",
    file: { hash: "pdf-hash", content: [
      { type: "text", text: "parsed text".repeat(100_000) },
      { type: "image_url", image_url: { url: "data:image/png;base64," + "B".repeat(1_000_000) } },
    ] },
  }];
  const withParsedAnnotation = estimateOpenRouterInputTokens(payload);
  assert(withParsedAnnotation < 35_000, "Parsed PDF annotation payloads must not count base64 bytes as tokens");
});

Deno.test("OpenRouter input estimate budgets image attachments without serializing signed URLs", () => {
  const payload = {
    messages: [{
      role: "user",
      content: [
        { type: "text", text: "What is in this picture?" },
        { type: "image_url", image_url: { url: "https://signed.example/" + "x".repeat(100_000) } },
      ],
    }],
    tools: [],
  };
  const estimate = estimateOpenRouterInputTokens(payload);
  assert(estimate < 3_000, "Signed image URLs must not inflate the token estimate");
  assert(estimate > 2_000, "Image input should receive a conservative vision allowance");
});

Deno.test("OpenRouter input estimate reserves the configured web search and fetch result budget", () => {
  const messages = [{ role: "user", content: "Research these sources and build an implementation." }];
  const plain = estimateOpenRouterInputTokens({ messages, tools: [] });
  const withWebTools = estimateOpenRouterInputTokens({
    messages,
    tools: [
      { type: "openrouter:web_search", parameters: { max_total_results: 15, max_uses: 3 } },
      { type: "openrouter:web_fetch", parameters: { max_uses: 4, max_content_tokens: 8_000 } },
    ],
  });
  assert(
    withWebTools - plain >= 32_000 + 15 * 512,
    "The context budget must reserve the maximum configured fetched pages and search results",
  );
});

Deno.test("OpenRouter known context reserves room for input and provider output cap", () => {
  const result = getOpenRouterOutputBudget(
    { messages: [{ role: "user", content: "hello" }], max_tokens: 32_768 },
    { context_length: 32_000, top_provider: { max_completion_tokens: 6_000 } },
  );
  assertEquals(result.ok, true, "Known model context should fit");
  assertEquals(result.maxTokens, 6_000, "Provider output cap should apply");
});

Deno.test("OpenRouter rejects prompts that leave insufficient output capacity", () => {
  const result = getOpenRouterOutputBudget(
    {
      messages: [{ role: "user", content: "x".repeat(100_000) }],
      max_tokens: 8_192,
    },
    { context_length: 8_192 },
  );
  assertEquals(result.ok, false, "Insufficient output capacity should fail");
  assertEquals(result.maxTokens, 0, "Rejected prompt must not request output");
});

Deno.test("OpenRouter caps output when router metadata is unavailable", () => {
  const result = getOpenRouterOutputBudget(
    { messages: [{ role: "user", content: "Build a small app" }], max_tokens: 32_768 },
    null,
  );
  assertEquals(result.ok, true, "Small prompt should pass safe unknown-model limit");
  assertEquals(result.maxTokens, 16_384, "Unknown-model output cap should apply");
});

Deno.test("OpenRouter rejects oversized prompts when context metadata is unavailable", () => {
  const result = getOpenRouterOutputBudget(
    {
      messages: [{ role: "user", content: "x".repeat(300_000) }],
      max_tokens: 8_192,
    },
    null,
  );
  assertEquals(result.ok, false, "Oversized unknown-model prompt should fail");
});


import { getParetoCodingScore, normalizeParetoCodingTier, resolveParetoCodingTier, PARETO_CODE_MODEL } from "./modelMapping.ts";
Deno.test("Pareto Code tiers map to OpenRouter coding-score thresholds", () => {
  assertEquals(PARETO_CODE_MODEL, "openrouter/pareto-code", "Code router model must be fixed");
  assertEquals(normalizeParetoCodingTier("low"), "low", "Low tier should be preserved");
  assertEquals(normalizeParetoCodingTier("medium"), "medium", "Medium tier should be preserved");
  assertEquals(normalizeParetoCodingTier("high"), "high", "High tier should be preserved");
  assertEquals(normalizeParetoCodingTier(undefined), "high", "Missing tier should default to High");
  assertEquals(normalizeParetoCodingTier(null), "high", "Null tier should default to High");
  assertEquals(normalizeParetoCodingTier("unexpected"), "high", "Invalid tiers should default to High");
  assertEquals(resolveParetoCodingTier("low", false), "high", "Legacy clients without an explicit selection should use High");
  assertEquals(resolveParetoCodingTier("low", true), "low", "Explicit Low selection should be preserved");
  assertEquals(resolveParetoCodingTier("medium", true), "medium", "Explicit Medium selection should be preserved");
  assertEquals(getParetoCodingScore("low"), 0, "Low tier score");
  assertEquals(getParetoCodingScore("medium"), 0.33, "Medium tier score");
  assertEquals(getParetoCodingScore("high"), 0.66, "High tier score");
});


Deno.test("reasoning retries expand output capacity while preserving larger caller budgets", () => {
  assertEquals(getReasoningRetryMaxTokens(4_096), 16_384, "A 4096-token exhausted response should retry with 16384 tokens");
  assertEquals(getReasoningRetryMaxTokens(8_192), 16_384, "An 8192-token exhausted response should retry with 16384 tokens");
  assertEquals(getReasoningRetryMaxTokens(32_768), 32_768, "A larger caller budget must not be reduced");
  assertEquals(getReasoningRetryMaxTokens(Number.NaN), 16_384, "Invalid budgets should use the safe retry maximum");
});
