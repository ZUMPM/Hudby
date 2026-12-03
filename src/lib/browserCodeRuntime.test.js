import assert from "node:assert/strict";
import test from "node:test";
import {
  createImportMap,
  getPackageName,
  resolveWorkspaceImport,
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
