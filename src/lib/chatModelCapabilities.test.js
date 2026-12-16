import test from "node:test";
import assert from "node:assert/strict";
import { getChatModelCapabilities, shouldAllowCrossModelFallback, selectedModelMatchesResponse } from "./chatModelCapabilities.js";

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

test("fails closed for optional capabilities when model metadata is unknown", () => {
  assert.deepEqual(getChatModelCapabilities({ id: "unknown/model" }), {
    supportsTools: false,
    supportsImages: false,
  });
});

test("supports documented Auto Router image input without synthetic architecture metadata", () => {
  assert.deepEqual(getChatModelCapabilities({
    id: "openrouter/auto",
    supported_parameters: ["tools", "response_format"],
    architecture: {},
  }), { supportsTools: true, supportsImages: true });
  assert.deepEqual(getChatModelCapabilities({
    id: "openrouter/auto-code",
    supported_parameters: ["tools", "response_format"],
    architecture: {},
  }), { supportsTools: true, supportsImages: false });
});

test("never silently substitutes another model, including Code and Auto beta", () => {
  assert.equal(shouldAllowCrossModelFallback("chat", "anthropic/claude-sonnet"), false);
  assert.equal(shouldAllowCrossModelFallback("chat", "openrouter/auto"), false);
  assert.equal(shouldAllowCrossModelFallback("chat", "openrouter/auto-beta"), false);
  assert.equal(shouldAllowCrossModelFallback("code", "openrouter/pareto-code"), false);
  assert.equal(shouldAllowCrossModelFallback("code", "anthropic/claude-sonnet"), false);
});

test("verifies the actual model returned by OpenRouter", () => {
  assert.equal(selectedModelMatchesResponse("anthropic/claude-sonnet:thinking", "anthropic/claude-sonnet"), true);
  assert.equal(selectedModelMatchesResponse("anthropic/claude-sonnet", "openai/gpt-5"), false);
  assert.equal(selectedModelMatchesResponse("anthropic/claude-sonnet", ""), false);
});
