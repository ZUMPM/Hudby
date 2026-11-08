import {
  estimateOpenRouterInputTokens,
  getOpenRouterOutputBudget,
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
