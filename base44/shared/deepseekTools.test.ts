import {
  getZeroUsageCodeFallbackModel,
  PARETO_CODE_MODEL,
} from "./modelMapping.ts";
import { buildOpenRouterModelInfoUrl } from "./openRouterModelInfo.ts";
import {
  CONNECTOR_TOOLS_REFRESH_TTL_MS,
  MAX_DEEPSEEK_CONNECTOR_TOOLS,
  shouldRefreshConnectorTools,
} from "./connectorToolRuntime.ts";

Deno.test("empty connector tool catalogs are refreshed when no check timestamp exists", () => {
  if (!shouldRefreshConnectorTools([], null)) {
    throw new Error(
      "An unchecked empty MCP tool catalog must be rediscovered.",
    );
  }
});

Deno.test("recently checked empty catalogs are not rediscovered on every file", () => {
  if (shouldRefreshConnectorTools([], new Date().toISOString())) {
    throw new Error(
      "A recently checked empty catalog should respect the refresh window.",
    );
  }
});

Deno.test("fresh MCP tool catalogs are reused within the refresh window", () => {
  const now = Date.now();
  const lastTestedAt = new Date(now - CONNECTOR_TOOLS_REFRESH_TTL_MS + 1000)
    .toISOString();
  if (
    shouldRefreshConnectorTools([{ name: "list_bases" }], lastTestedAt, now)
  ) {
    throw new Error("A recently refreshed MCP tool catalog should be reused.");
  }
});

Deno.test("stale MCP tool catalogs are refreshed", () => {
  const now = Date.now();
  const lastTestedAt = new Date(now - CONNECTOR_TOOLS_REFRESH_TTL_MS - 1000)
    .toISOString();
  if (
    !shouldRefreshConnectorTools([{ name: "list_bases" }], lastTestedAt, now)
  ) {
    throw new Error("A stale MCP tool catalog must be rediscovered.");
  }
});

Deno.test("connector tool budget leaves room for the official docs tool", () => {
  if (
    MAX_DEEPSEEK_CONNECTOR_TOOLS !== 127 ||
    MAX_DEEPSEEK_CONNECTOR_TOOLS + 1 > 128
  ) {
    throw new Error(
      "App Builder must stay within DeepSeek's 128-function limit.",
    );
  }
});

Deno.test(
  "Code generation uses Auto Code recovery without silently upgrading Free",
  () => {
    if (
      getZeroUsageCodeFallbackModel(PARETO_CODE_MODEL) !==
        "openrouter/auto-code"
    ) {
      throw new Error("Pareto Code must recover through OpenRouter Auto Code.");
    }
    if (
      getZeroUsageCodeFallbackModel("openrouter/auto") !==
        "openrouter/auto-code"
    ) {
      throw new Error(
        "Generic Auto Code requests must recover through the coding router.",
      );
    }
    if (getZeroUsageCodeFallbackModel("openrouter/auto-code") !== null) {
      throw new Error("Auto Code must not recursively fall back to itself.");
    }
    if (
      getZeroUsageCodeFallbackModel("anthropic/claude-example") !==
        "openrouter/auto-code"
    ) {
      throw new Error(
        "A fixed model must have one OpenRouter Auto Code fallback.",
      );
    }
    if (
      getZeroUsageCodeFallbackModel("openrouter/free") !== null ||
      getZeroUsageCodeFallbackModel("hudby-free") !== null
    ) {
      throw new Error(
        "A user-selected retired free model must never silently fall back to a paid route.",
      );
    }
  },
);

Deno.test(
  "OpenRouter model metadata uses the documented singular model endpoint",
  () => {
    const url = buildOpenRouterModelInfoUrl("openai/gpt-4o");
    if (url !== "https://openrouter.ai/api/v1/model/openai/gpt-4o") {
      throw new Error(`Unexpected OpenRouter model metadata URL: ${url}`);
    }
  },
);

Deno.test(
  "OpenRouter model metadata preserves encoded model variants",
  () => {
    const url = buildOpenRouterModelInfoUrl("google/gemini-2.5-flash:free");
    if (
      url !==
        "https://openrouter.ai/api/v1/model/google/gemini-2.5-flash%3Afree"
    ) {
      throw new Error(
        `Unexpected OpenRouter variant metadata URL: ${url}`,
      );
    }
  },
);

Deno.test(
  "OpenRouter router aliases skip single-model metadata lookup",
  () => {
    if (buildOpenRouterModelInfoUrl("openrouter/auto") !== null) {
      throw new Error(
        "OpenRouter router aliases must not request fixed-model metadata.",
      );
    }
    if (buildOpenRouterModelInfoUrl("not-a-model-id") !== null) {
      throw new Error(
        "Model IDs without an author/slug must not produce metadata URLs.",
      );
    }
  },
);
