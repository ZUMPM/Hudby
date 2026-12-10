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
