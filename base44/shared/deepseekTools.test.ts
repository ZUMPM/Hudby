import {
  getZeroUsageCodeFallbackModel,
  PARETO_CODE_MODEL,
} from "./modelMapping.ts";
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
    if (getZeroUsageCodeFallbackModel("openrouter/free") !== null) {
      throw new Error(
        "A user-selected free model must never silently fall back to a paid route.",
      );
    }
  },
);
