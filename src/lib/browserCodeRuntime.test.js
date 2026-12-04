import assert from "node:assert/strict";
import test from "node:test";
import {
  createImportMap,
  getPackageName,
  rewriteReactCoreImports,
  deferBrowserModuleExecution,
  getSupabasePublicEnvironment,
  resolveWorkspaceImport,
  resolvePreviewPagePath,
  resolveHtmlPageLink,
  rewriteReactRouterImports,
} from "./browserCodeRuntime.js";

test("workspace preview resolves extensionless relative TypeScript and JSX imports", () => {
  const files = new Map([
    ["src/main.tsx", { path: "src/main.tsx", content: "" }],
    ["src/App.tsx", { path: "src/App.tsx", content: "" }],
    ["src/components/Hero.jsx", { path: "src/components/Hero.jsx", content: "" }],
    ["src/lib/utils.ts", { path: "src/lib/utils.ts", content: "" }],
    ["shared/types.ts", { path: "shared/types.ts", content: "" }],
  ]);

  assert.equal(resolveWorkspaceImport("src/main.tsx", "./App", files), "src/App.tsx");
  assert.equal(resolveWorkspaceImport("src/App.tsx", "./components/Hero", files), "src/components/Hero.jsx");
  assert.equal(resolveWorkspaceImport("src/components/Hero.jsx", "@/lib/utils", files), "src/lib/utils.ts");
  assert.equal(resolveWorkspaceImport("src/App.tsx", "../shared/types", files), "shared/types.ts");
});

test("workspace preview resolves public-root assets without treating npm packages as files", () => {
  const files = new Map([
    ["public/logo.svg", { path: "public/logo.svg", content: "<svg/>" }],
    ["src/assets/hero.svg", { path: "src/assets/hero.svg", content: "<svg/>" }],
  ]);

  assert.equal(resolveWorkspaceImport("src/App.tsx", "/logo.svg", files), "public/logo.svg");
  assert.equal(resolveWorkspaceImport("src/App.tsx", "./assets/hero.svg", files), "src/assets/hero.svg");
  assert.equal(resolveWorkspaceImport("src/App.tsx", "lucide-react", files), null);
});

test("package resolver understands scoped packages and package subpaths", () => {
  assert.equal(getPackageName("react"), "react");
  assert.equal(getPackageName("react-dom/client"), "react-dom");
  assert.equal(getPackageName("@radix-ui/react-dialog"), "@radix-ui/react-dialog");
  assert.equal(getPackageName("@radix-ui/react-dialog/AlertDialog"), "@radix-ui/react-dialog");
  assert.equal(getPackageName("./components/Hero"), null);
  assert.equal(getPackageName("node:fs"), null);
});

test("browser import map pins the app React runtime and maps requested npm packages", () => {
  const files = new Map([
    ["src/main.tsx", {
      path: "src/main.tsx",
      content: [
        'import React from "react";',
        'import { createRoot } from "react-dom/client";',
        'import { motion } from "framer-motion";',
        'import { Dialog } from "@radix-ui/react-dialog";',
      ].join("\n"),
    }],
  ]);
  const manifest = {
    dependencies: {
      react: "^18.2.0",
      "react-dom": "^18.2.0",
      "framer-motion": "^11.16.4",
      "@radix-ui/react-dialog": "^1.1.6",
    },
  };
  const map = createImportMap(files, manifest).imports;

  assert.match(map.react, /react@18\.2\.0/);
  assert.match(map["react-dom/client"], /react-dom@18\.2\.0\/client/);
  assert.match(map["framer-motion"], /framer-motion@11\.16\.4/);
  assert.match(map["@radix-ui/react-dialog"], /@radix-ui\/react-dialog@1\.1\.6/);
  assert.match(map["framer-motion"], /external=react,react-dom/);
});


test("browser preview uses only the verified development Supabase publishable key", () => {
  const devUrl = "https://development123.supabase.co";
  const devKey = "sb_publishable_development123456";
  const productionUrl = "https://production123.supabase.co";
  const productionKey = "sb_publishable_production123456";
  const env = getSupabasePublicEnvironment({
    active_connectors: ["supabase"],
    integration_config: {
      supabase: {
        provider_id: "supabase",
        resource_status: "ready",
        resource_project_url: devUrl,
        resource_publishable_key: devKey,
        production_project_url: productionUrl,
        production_publishable_key: productionKey,
      },
    },
  });

  assert.equal(env.VITE_SUPABASE_URL, devUrl);
  assert.equal(env.VITE_SUPABASE_ANON_KEY, devKey);
  assert.equal(env.VITE_SUPABASE_PUBLISHABLE_KEY, devKey);
  assert.notEqual(env.VITE_SUPABASE_URL, productionUrl);
  assert.notEqual(env.VITE_SUPABASE_PUBLISHABLE_KEY, productionKey);
});

test("browser preview never falls back to production or accepts a secret Supabase key", () => {
  const productionOnly = getSupabasePublicEnvironment({
    active_connectors: ["supabase"],
    integration_config: {
      supabase: {
        provider_id: "supabase",
        resource_status: "ready",
        production_project_url: "https://production123.supabase.co",
        production_publishable_key: "sb_publishable_production123456",
      },
    },
  });
  assert.deepEqual(productionOnly, {});

  const secretKey = getSupabasePublicEnvironment({
    active_connectors: ["supabase"],
    integration_config: {
      supabase: {
        provider_id: "supabase",
        resource_status: "ready",
        resource_project_url: "https://development123.supabase.co",
        resource_publishable_key: "sb_secret_do_not_expose_123456",
      },
    },
  });
  assert.deepEqual(secretKey, {});
});


test("browser preview ignores inactive Supabase connector configurations", () => {
  const env = getSupabasePublicEnvironment({
    active_connectors: [],
    integration_config: {
      supabase: {
        provider_id: "supabase",
        resource_status: "ready",
        resource_project_url: "https://development123.supabase.co",
        resource_publishable_key: "sb_publishable_development123456",
      },
    },
  });
  assert.deepEqual(env, {});
});


test("legacy React core import helper rewrites supported default and namespace imports", () => {
  const source = [
    'import React from "react";',
    'import * as ReactDOMClient from "react-dom/client";',
    'import * as ReactDOM from "react-dom";',
  ].join("\n");
  const output = rewriteReactCoreImports(source);
  assert.equal(output.includes('from "react"'), false);
  assert.equal(output.includes('from "react-dom/client"'), false);
  assert.equal(output.includes('from "react-dom"'), false);
  assert.match(output, /const React = globalThis\.__HUDBY_REACT_VENDOR__\.default/);
  assert.match(output, /const ReactDOMClient = globalThis\.__HUDBY_REACT_VENDOR__\.ReactDOMClient/);
  assert.match(output, /const ReactDOM = globalThis\.__HUDBY_REACT_VENDOR__\.ReactDOM/);
});

test("defers browser entry execution until after static module imports resolve", () => {
  const source = [
    'import { motion } from "framer-motion";',
    'import "some-side-effect-package";',
    'const { createRoot } = globalThis.__HUDBY_REACT_VENDOR__;',
    'createRoot(document.getElementById("root")).render(motion.div);',
    'export { motion };',
  ].join("\n");
  const output = deferBrowserModuleExecution(source);

  assert.ok(output.startsWith('import { motion } from "framer-motion";'));
  assert.ok(output.includes('import "some-side-effect-package";'));
  assert.ok(output.includes("globalThis.__HUDBY_PREVIEW_MOUNT__ = async () => {"));
  assert.ok(output.includes('createRoot(document.getElementById("root")).render(motion.div);'));
  assert.equal(output.includes("export { motion };"), false);
  assert.ok(output.indexOf("import { motion }") < output.indexOf("__HUDBY_PREVIEW_MOUNT__"));
});


test("hoists static imports emitted after bundled module sections before preview mount wrapping", () => {
  const source = [
    'import { StrictMode } from "react";',
    "function App() { return StrictMode; }",
    'import { jsx as jsx2 } from "react/jsx-runtime";',
    "const example = `",
    'import { fake } from "template";',
    "`;",
    "/*",
    'import { fakeComment } from "comment";',
    "*/",
    "globalThis.mount = jsx2;",
  ].join("\n");
  const deferred = deferBrowserModuleExecution(source);
  assert.match(deferred, /^import \{ StrictMode \} from "react";\nimport \{ jsx as jsx2 \} from "react\/jsx-runtime";\n/);
  assert.equal(deferred.split('import { jsx as jsx2 } from "react/jsx-runtime";').length - 1, 1);
  assert.ok(deferred.includes('const example = `\nimport { fake } from "template";\n`;'));
  assert.ok(deferred.includes('/*\nimport { fakeComment } from "comment";\n*/'));
  assert.match(deferred, /globalThis\.mount = jsx2;/);
});

test("static preview resolves root, named and nested HTML pages", () => {
  const files = new Map([
    ["index.html", { path: "index.html", content: "" }],
    ["about.html", { path: "about.html", content: "" }],
    ["services/index.html", { path: "services/index.html", content: "" }],
  ]);
  assert.equal(resolvePreviewPagePath("/", files), "index.html");
  assert.equal(resolvePreviewPagePath("/about", files), "about.html");
  assert.equal(resolvePreviewPagePath("/about.html", files), "about.html");
  assert.equal(resolvePreviewPagePath("/services/", files), "services/index.html");
  assert.equal(resolvePreviewPagePath("/missing", files), null);
});

test("static preview resolves relative internal page links without capturing external or hash links", () => {
  const files = new Map([
    ["index.html", { path: "index.html", content: "" }],
    ["pages/home.html", { path: "pages/home.html", content: "" }],
    ["pages/about.html", { path: "pages/about.html", content: "" }],
    ["contact.html", { path: "contact.html", content: "" }],
  ]);
  assert.equal(resolveHtmlPageLink("pages/home.html", "about.html", files), "pages/about.html");
  assert.equal(resolveHtmlPageLink("pages/home.html", "../contact.html", files), "contact.html");
  assert.equal(resolveHtmlPageLink("index.html", "/pages/about", files), "pages/about.html");
  assert.equal(resolveHtmlPageLink("index.html", "#features", files), null);
  assert.equal(resolveHtmlPageLink("index.html", "https://example.com/about", files), null);
});


test("isolated React preview maps browser history routers to memory routers", () => {
  const source = [
    'import { BrowserRouter, Routes, Route, createBrowserRouter as makeRouter } from "react-router-dom";',
    'import { BrowserRouter as Router } from "react-router-dom";',
  ].join("\n");
  const rewritten = rewriteReactRouterImports(source);
  assert.match(rewritten, /MemoryRouter as BrowserRouter/);
  assert.match(rewritten, /createMemoryRouter as makeRouter/);
  assert.match(rewritten, /MemoryRouter as Router/);
});


test("rewrites standalone BrowserRouter and createBrowserRouter imports before the closing brace", () => {
  const source = [
    'import { BrowserRouter } from "react-router-dom";',
    'import { createBrowserRouter } from "react-router-dom";',
  ].join("\n");
  const rewritten = rewriteReactRouterImports(source);
  assert.match(rewritten, /MemoryRouter as BrowserRouter/);
  assert.match(rewritten, /createMemoryRouter as createBrowserRouter/);
  assert.doesNotMatch(rewritten, /import \{ BrowserRouter \}/);
  assert.doesNotMatch(rewritten, /import \{ createBrowserRouter \}/);
});

test("isolated preview import map pins React and ReactDOM to the generated workspace version", () => {
  const files = new Map([
    ["src/main.tsx", {
      path: "src/main.tsx",
      content: 'import { jsx as _jsx } from "react/jsx-runtime"; import { createRoot } from "react-dom/client";',
    }],
  ]);
  const manifest = {
    dependencies: {
      react: "19.1.0",
      "react-dom": "19.1.0",
    },
  };
  const imports = createImportMap(files, manifest).imports;
  assert.match(imports.react, /react@19\.1\.0/);
  assert.match(imports["react/jsx-runtime"], /react@19\.1\.0\/jsx-runtime/);
  assert.match(imports["react-dom/client"], /react-dom@19\.1\.0\/client/);
});
