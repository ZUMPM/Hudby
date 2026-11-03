import { fetchDesignSources } from "./designLibrary.ts";
import { codeModePrompt, implementFilePrompt, planPrompt } from "./prompts.ts";

Deno.test("App Builder design references are stack-aware and license-safe", async () => {
  const originalFetch = globalThis.fetch;
  let fetchCalls = 0;

  try {
    globalThis.fetch = async () => {
      fetchCalls += 1;
      return new Response(JSON.stringify({
        license: "MIT",
        dependencies: ["framer-motion"],
        files: [{ path: "AuroraBackground.tsx", content: "export default function AuroraBackground() { return <div />; }" }],
      }), { status: 200, headers: { "content-type": "application/json" } });
    };
    const staticResult = await fetchDesignSources("aurora background", "static-html", 1);
    if (staticResult !== "" || fetchCalls !== 0) {
      throw new Error("Static HTML projects must not receive React registry source.");
    }

    const reactResult = await fetchDesignSources("aurora background", "React + Vite", 3);
    if (!reactResult.includes("Velora, MIT") || !reactResult.includes("AuroraBackground.tsx") || !reactResult.includes("Registry dependencies: framer-motion") || (reactResult.match(/Velora, MIT/g) || []).length < 2) {
      throw new Error("Expected multiple selected MIT component references and dependency metadata.");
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
  if (!appBuilderPrompt.includes("only when the user explicitly wants a simple informational brochure") || !appBuilderPrompt.includes("any agency, marketing, brand, portfolio or product website requesting premium") || !appBuilderPrompt.includes("even when it is a single page")) {
    throw new Error("Stack selection must reserve static HTML for explicitly simple sites and use React for premium one-page marketing websites.");
  }
  const premiumOnePager = planPrompt("Build a premium one-page marketing agency website with modern UI/UX and a dark theme.");
  if (!premiumOnePager.includes("even when it is a single page") || !premiumOnePager.includes("A one-page brief does not automatically mean a static site")) {
    throw new Error("A premium one-page marketing website must default to React rather than static HTML.");
  }
  if (codeMode.includes("genuinely separate pages")) {
    throw new Error("App Builder-specific rules leaked into the separate Code mode.");
  }
  for (const phrase of ["do not interpret quality as minimalism", "several complementary visual moments", "recognisable motion system", "Do not rely on build success as proof"]) {
    if (!appBuilderPrompt.includes(phrase)) {
      throw new Error("Premium visual generation guidance is missing: " + phrase);
    }
  }
  if (!appBuilderPrompt.includes('"motion_system"') || !appBuilderPrompt.includes('"visual_assets"') || !appBuilderPrompt.includes('"interaction_design"')) {
    throw new Error("New project design direction must plan motion, visual assets and interaction design explicitly.");
  }
  const implementation = implementFilePrompt({
    project: { title: "Visual test", framework: "React + Vite", build_command: "npm run build", output_dir: "dist" },
    target: { path: "src/styles.css", summary: "Visual system" }, targets: [{ path: "src/styles.css" }],
    allPaths: ["src/styles.css"], current: null, written: [], instruction: "Build a premium animated landing page",
  });
  if (implementation.includes("Do not add decorative CSS that is not required") || !implementation.includes("signature interaction") || !implementation.includes("layered backgrounds")) {
    throw new Error("Implementation prompt must encourage deliberate visual craft and motion without suppressing purposeful CSS.");
  }
});


Deno.test("App Builder planning and implementation preserve durable project memory", async () => {
  const { taskPlanPrompt, implementFilePrompt } = await import("./prompts.ts");
  const project = {
    title: "Existing application",
    framework: "React + Vite",
    build_command: "npm run build",
    output_dir: "dist",
    plan: {
      design_direction: { palette: [{ name: "Ink", hex: "#101820" }] },
      project_memory: {
        decisions: ["Keep the existing authentication flow"],
        constraints: ["Do not replace the working dashboard"],
      },
    },
  };
  const planning = taskPlanPrompt(project, ["src/App.jsx"], "Add a settings page", "", "");
  const implementation = implementFilePrompt({
    project,
    target: { path: "src/App.jsx", summary: "Main application shell" },
    targets: [{ path: "src/App.jsx", summary: "Main application shell" }],
    allPaths: ["src/App.jsx"],
    current: "export default function App() { return <main />; }",
    written: [],
    instruction: "Add a settings page",
  });
  for (const prompt of [planning, implementation]) {
    if (!prompt.includes("Keep the existing authentication flow") ||
      !prompt.includes("Do not replace the working dashboard")) {
      throw new Error("Durable project decisions and constraints must reach planning and generation.");
    }
  }
  if (!planning.includes('"acceptance_criteria"') || !planning.includes('"decisions"') || !planning.includes('"risks"')) {
    throw new Error("Existing-project planning must request a complete structured plan.");
  }
});
