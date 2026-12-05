const raw = String.raw;

export function createLocalWorkspacePlan(request = "") {
  const description = String(request || "").trim();
  return {
    task_type: "build",
    __generation_mode: "direct_local",
    summary: description
      ? "Build the requested app in the local workspace."
      : "Create a working local React application.",
    acceptance_criteria: [
      "The workspace has a valid React entry point before AI generation begins.",
      "The generated application and styles compile in HUDBY's isolated browser preview.",
      "All generated files are checkpointed before the task is marked complete.",
    ],
    impacted_files: [
      {
        path: "src/App.tsx",
        action: "modify",
        summary:
          "Implement the requested application UI using the existing React starter.",
      },
      {
        path: "src/styles.css",
        action: "modify",
        summary:
          "Implement responsive application styling for the requested UI.",
      },
    ],
  };
}

export function createLocalWorkspaceScaffold() {
  return [
    {
      path: "package.json",
      content: JSON.stringify(
        {
          name: "hudby-local-workspace",
          private: true,
          version: "1.0.0",
          type: "module",
          scripts: {
            dev: "vite",
            build: "vite build",
            preview: "vite preview",
          },
          dependencies: {
            react: "18.2.0",
            "react-dom": "18.2.0",
            "lucide-react": "^0.475.0",
          },
          devDependencies: {
            "@vitejs/plugin-react": "4.3.4",
            typescript: "5.8.2",
            vite: "6.0.7",
          },
        },
        null,
        2,
      ) + "\n",
    },
    {
      path: "index.html",
      content: raw`<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta name="theme-color" content="#ffffff" />
    <title>New HUDBY App</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
`,
    },
    {
      path: "vite.config.ts",
      content: raw`import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({ plugins: [react()] });
`,
    },
    {
      path: "tsconfig.json",
      content: JSON.stringify(
        {
          compilerOptions: {
            target: "ES2020",
            useDefineForClassFields: true,
            lib: ["ES2020", "DOM", "DOM.Iterable"],
            allowJs: true,
            skipLibCheck: true,
            esModuleInterop: true,
            allowSyntheticDefaultImports: true,
            strict: true,
            forceConsistentCasingInFileNames: true,
            module: "ESNext",
            moduleResolution: "Bundler",
            resolveJsonModule: true,
            isolatedModules: true,
            noEmit: true,
            jsx: "react-jsx",
          },
          include: ["src"],
        },
        null,
        2,
      ) + "\n",
    },
    {
      path: "src/main.tsx",
      content: raw`import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";

const rootElement = document.getElementById("root");
if (!rootElement) throw new Error("The app root element is missing.");

createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
`,
    },
    {
      path: "src/App.tsx",
      content: raw`export default function App() {
  return (
    <main className="starter-screen">
      <section className="starter-card">
        <span className="starter-eyebrow">HUDBY WORKSPACE</span>
        <h1>Your app starts here.</h1>
        <p>Your workspace is ready. HUDBY will build your requested experience here.</p>
      </section>
    </main>
  );
}
`,
    },
    {
      path: "src/styles.css",
      content:
        raw`:root { font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #172033; background: #f5f7fb; font-synthesis: none; text-rendering: optimizeLegibility; }
* { box-sizing: border-box; }
html, body, #root { min-height: 100%; margin: 0; }
body { min-width: 320px; min-height: 100vh; }
button, input, textarea, select { font: inherit; }
.starter-screen { min-height: 100vh; display: grid; place-items: center; padding: 32px 20px; }
.starter-card { width: min(100%, 680px); padding: clamp(28px, 6vw, 56px); border: 1px solid #e5eaf2; border-radius: 24px; background: #fff; box-shadow: 0 24px 80px rgba(25, 42, 70, .08); }
.starter-eyebrow { color: #64748b; font-size: 11px; font-weight: 700; letter-spacing: .16em; }
.starter-card h1 { margin: 18px 0 12px; font-size: clamp(32px, 6vw, 52px); line-height: 1.05; letter-spacing: -.045em; }
.starter-card p { max-width: 48ch; margin: 0; color: #64748b; font-size: 16px; line-height: 1.7; }
`,
    },
  ];
}
