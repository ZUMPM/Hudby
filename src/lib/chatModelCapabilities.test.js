import test from "node:test";
import assert from "node:assert/strict";
import { getChatModelCapabilities } from "./chatModelCapabilities.js";

test("uses explicit OpenRouter tool and image capabilities", () => {
  assert.deepEqual(getChatModelCapabilities({
    supported_parameters: ["tools", "reasoning"],
    architecture: { input_modalities: ["text", "image"] },
  }), { supportsTools: true, supportsImages: true });
  assert.deepEqual(getChatModelCapabilities({
    supported_parameters: ["reasoning"],
    architecture: { input_modalities: ["text"] },
  }), { supportsTools: false, supportsImages: false });
});

test("does not disable capabilities when model metadata is unknown", () => {
  assert.deepEqual(getChatModelCapabilities({ id: "openrouter/auto" }), {
    supportsTools: true,
    supportsImages: true,
  });
});

test("supports synthetic Auto model metadata", () => {
  assert.deepEqual(getChatModelCapabilities({
    id: "openrouter/auto",
    supported_parameters: ["tools", "response_format"],
    architecture: {},
  }), { supportsTools: true, supportsImages: true });
});

test("only code routing and explicit Auto beta may cross model routes", async () => {
  const { shouldAllowCrossModelFallback } = await import("./chatModelCapabilities.js");
  assert.equal(shouldAllowCrossModelFallback("chat", "anthropic/claude-sonnet"), false);
  assert.equal(shouldAllowCrossModelFallback("chat", "openrouter/auto"), false);
  assert.equal(shouldAllowCrossModelFallback("chat", "openrouter/auto-beta"), true);
  assert.equal(shouldAllowCrossModelFallback("code", "anthropic/claude-sonnet"), true);
});

test("verifies the actual model returned by OpenRouter", async () => {
  const { selectedModelMatchesResponse } = await import("./chatModelCapabilities.js");
  assert.equal(selectedModelMatchesResponse("anthropic/claude-sonnet:thinking", "anthropic/claude-sonnet"), true);
  assert.equal(selectedModelMatchesResponse("anthropic/claude-sonnet", "openai/gpt-5"), false);
  assert.equal(selectedModelMatchesResponse("anthropic/claude-sonnet", ""), false);
});
