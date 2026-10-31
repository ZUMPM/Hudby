import { fetchDesignSources } from "./designLibrary.ts";
import { codeModePrompt, planPrompt } from "./prompts.ts";

Deno.test("App Builder design references are stack-aware and license-safe", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;

  try {
    globalThis.fetch = async () => {
      fetchCalls += 1;
      throw new Error("Static projects must not fetch React component source.");
    };
    const staticResult = await fetchDesignSources("aurora background", "static-html", 1);
    if (staticResult !== "" || fetchCalls !== 0) {
      throw new Error("Static HTML projects should receive design docs, not React source fetches.");
    }

    globalThis.fetch = async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify({
        license: "MIT",
        dependencies: ["framer-motion"],
        files: [{ path: "AuroraBackground.tsx", content: "export default function AuroraBackground() { return <div />; }" }],
      }), { status: 200, headers: { "content-type": "application/json" } });
    };
    const reactResult = await fetchDesignSources("aurora background", "React + Vite", 1);
    if (!reactResult.includes("Velora, MIT") || !reactResult.includes("AuroraBackground.tsx") || !reactResult.includes("Registry dependencies: framer-motion")) {
      throw new Error("Expected the selected MIT component source and dependency metadata.");
    }

    globalThis.fetch = async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify({
        license: "MIT + Commons Clause",
        files: [{ path: "Restricted.tsx", content: "export default function Restricted() { return null; }" }],
      }), { status: 200, headers: { "content-type": "application/json" } });
    };
    const restrictedResult = await fetchDesignSources("aurora background", "React + Vite", 1);
    if (restrictedResult !== "") {
      throw new Error("Registry source with additional restrictions must not be injected.");
    }
  } finally {
    globalThis.fetch = originalFetch;
  }
});

Deno.test("multi-page quality rules are isolated to App Builder", () => {
  const appBuilderPrompt = planPrompt("Build a multi-page agency website");
  const codeMode = codeModePrompt("Update this function", [], "");

  if (!appBuilderPrompt.includes("genuinely separate pages")) {
    throw new Error("App Builder planning prompt is missing multi-page quality rules.");
  }
  if (!appBuilderPrompt.includes('"design_direction"') || !appBuilderPrompt.includes('"design_review"') || !appBuilderPrompt.includes('"surface_mode"')) {
    throw new Error("New App Builder plans must include a visitor mode, distinct art direction and a self-critique.");
  }
  if (codeMode.includes("genuinely separate pages")) {
    throw new Error("App Builder-specific rules leaked into the separate Code mode.");
  }
});
