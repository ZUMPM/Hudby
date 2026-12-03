import { chromium } from "playwright";
import fs from "node:fs/promises";

const baseUrl = process.env.PREVIEW_URL;
if (!baseUrl) throw new Error("PREVIEW_URL is required.");

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ deviceScaleFactor: 1 });
const runtimeErrors = [];
page.on("pageerror", (error) => runtimeErrors.push(error.message));

const viewports = [
  { name: "desktop", width: 1440, height: 1000 },
  { name: "tablet", width: 768, height: 1024 },
  { name: "mobile", width: 390, height: 844 },
];
const routes = ["/login", "/docs", "/legal"];
const report = [];

try {
  await fs.mkdir("artifacts/preview-smoke", { recursive: true });

  for (const viewport of viewports) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });

    for (const route of routes) {
      const response = await page.goto(new URL(route, baseUrl).toString(), {
        waitUntil: "domcontentloaded",
        timeout: 60000,
      });
      if (!response || !response.ok()) {
        throw new Error(`Preview route ${route} returned ${response?.status() ?? "no response"}`);
      }

      await page.locator("#root > *").first().waitFor({ state: "visible", timeout: 30000 });
      await page.waitForTimeout(1200);

      const state = await page.evaluate(() => ({
        title: document.title,
        textLength: document.querySelector("#root")?.innerText?.trim().length ?? 0,
        viewportWidth: window.innerWidth,
        documentWidth: document.documentElement.scrollWidth,
        stylesheetCount: document.styleSheets.length,
      }));

      if (state.textLength < 10) throw new Error(`${route} rendered an empty application root`);
      if (state.stylesheetCount < 1) throw new Error(`${route} did not load application stylesheets`);

      const horizontalOverflow = state.documentWidth > state.viewportWidth + 2;
      report.push({ viewport: viewport.name, route, ...state, horizontalOverflow });

      await page.screenshot({
        path: `artifacts/preview-smoke/${viewport.name}-${route.slice(1)}.png`,
        fullPage: true,
      });
    }
  }

  await page.setViewportSize({ width: 1440, height: 1000 });
  const protectedRoutes = {};
  for (const route of ["/image", "/code"]) {
    await page.goto(new URL(route, baseUrl).toString(), {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    await page.waitForTimeout(1000);
    const destination = new URL(page.url());
    protectedRoutes[route] = destination.pathname;
    if (destination.pathname !== "/login") {
      throw new Error(`Unauthenticated ${route} did not redirect to /login (landed on ${destination.pathname})`);
    }
  }

  const assetNames = await fs.readdir("dist/assets");
  const runtimeAsset = assetNames.find((name) => /^browserCodeRuntime-.*\.js$/i.test(name));
  if (!runtimeAsset) throw new Error("The private browser compiler chunk was not emitted in the production build.");
  const runtimeUrl = new URL(`/assets/${runtimeAsset}`, baseUrl).toString();
  const runtimeSmoke = await page.evaluate(async (moduleUrl) => {
    const runtime = await import(moduleUrl);
    const files = [
      { path: "package.json", content: JSON.stringify({ dependencies: { react: "^18.2.0", "react-dom": "^18.2.0" } }) },
      { path: "index.html", content: "<!doctype html><html><head><title>Runtime smoke</title><link rel='stylesheet' href='/src/index.css'></head><body><div id='root'></div></body></html>" },
      { path: "src/main.tsx", content: "import React from 'react'; import { createRoot } from 'react-dom/client'; import App from './App'; createRoot(document.getElementById('root')!).render(<App />);" },
      { path: "src/App.tsx", content: "export default function App(){ return <main><h1>HUDBY browser runtime works</h1></main>; }" },
      { path: "src/index.css", content: "body { margin: 0; color: #111827; }" },
    ];
    const reactBuild = await runtime.buildBrowserPreview({ framework: "React + Vite + TypeScript" }, files);
    const unresolvedReactImports = [...reactBuild.reactVendor.matchAll(/\bfrom\s*["']([^"']+)["']/g)]
      .map((match) => match[1])
      .filter((specifier) => specifier === "react" || specifier.startsWith("react/") || specifier === "react-dom" || specifier.startsWith("react-dom/"));
    const appReactImports = [...reactBuild.js.matchAll(/\b(?:from|import)\s*["'](react(?:\/[^"']*)?|react-dom(?:\/[^"']*)?)["']/g)];
    if (!reactBuild.js || !reactBuild.reactVendor || unresolvedReactImports.length || appReactImports.length || !reactBuild.importMap?.imports?.react || !reactBuild.css.includes("margin")) {
      throw new Error("Browser compiler did not emit a self-contained React runtime, rewritten JavaScript, import map and CSS. Vendor imports: " + unresolvedReactImports.join(", ") + "; app imports: " + appReactImports.map((match) => match[1]).join(", "));
    }
    const staticBuild = await runtime.buildBrowserPreview({ framework: "Static HTML/CSS/JS" }, [
      { path: "index.html", content: "<!doctype html><html><head><link rel='stylesheet' href='styles.css'></head><body><main id='app'><h1>Static smoke</h1></main><script src='script.js'></script></body></html>" },
      { path: "styles.css", content: "main { padding: 24px; color: #123456; }" },
      { path: "script.js", content: "document.querySelector('h1').dataset.preview = 'ready';" },
    ]);
    if (!staticBuild.js || !staticBuild.css.includes("padding") || !staticBuild.html.includes("Static smoke")) {
      throw new Error("Browser compiler did not build the static HTML/CSS/JS workspace.");
    }

    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.style.cssText = "position:fixed;left:-10000px;top:0;width:800px;height:600px";
    iframe.srcdoc = `<!doctype html><html><head></head><body><div id="root"></div><script>
      window.addEventListener("error", (event) => parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "iframe-global-error", ok: false, error: String(event.message || event.error?.message || "Unknown iframe script error") }, "*"));
      window.addEventListener("unhandledrejection", (event) => parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "iframe-unhandled-rejection", ok: false, error: String(event.reason?.message || event.reason || "Unhandled iframe promise rejection") }, "*"));
      window.addEventListener("message", async (event) => {
        if (event.source !== parent || event.data?.type !== "hudby-runtime-smoke") return;
        const data = event.data;
        let reactVendorUrl = null;
        try {
          parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "received", ok: false }, "*");
          const parsed = new DOMParser().parseFromString(String(data.html || ""), "text/html");
          document.documentElement.lang = parsed.documentElement.lang || "en";
          document.title = parsed.title || "HUDBY runtime smoke";
          document.head.innerHTML = parsed.head.innerHTML;
          document.body.innerHTML = parsed.body.innerHTML;
          globalThis.__HUDBY_ENV__ = data.env || {};
          const map = document.createElement("script");
          map.type = "importmap";
          map.textContent = JSON.stringify(data.importMap);
          document.head.appendChild(map);
          parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "importmap-ready", ok: false }, "*");
          const style = document.createElement("style");
          style.textContent = data.css || "";
          document.head.appendChild(style);
          if (data.reactVendor) {
            reactVendorUrl = URL.createObjectURL(new Blob([String(data.reactVendor)], { type: "text/javascript" }));
          }
          if (reactVendorUrl && data.importMap?.imports) {
            for (const specifier of Object.keys(data.importMap.imports)) {
              if (specifier === "react" || specifier.startsWith("react/") || specifier === "react-dom" || specifier.startsWith("react-dom/")) {
                data.importMap.imports[specifier] = reactVendorUrl;
              }
            }
          }
          if (reactVendorUrl) {
            parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "react-vendor-import-start", ok: false }, "*");
            globalThis.__HUDBY_REACT_VENDOR__ = await new Promise((resolve, reject) => {
              const timeout = window.setTimeout(() => reject(new Error("Local React vendor import timed out after 15 seconds.")), 15000);
              import(reactVendorUrl).then((module) => {
                window.clearTimeout(timeout);
                resolve(module);
              }).catch((error) => {
                window.clearTimeout(timeout);
                reject(error);
              });
            });
            parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "react-vendor-import-ready", ok: false }, "*");
          }
          parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "module-import-start", ok: false }, "*");
          await new Promise((resolve, reject) => {
            const moduleScript = document.createElement("script");
            moduleScript.type = "module";
            const readyEvent = "hudby-runtime-smoke-module-ready";
            const moduleStartupTimeout = window.setTimeout(() => {
              window.removeEventListener(readyEvent, handleReady);
              reject(new Error("Generated workspace module did not finish executing within 30 seconds. Check unresolved package imports and browser console errors."));
            }, 30000);
            const handleReady = () => {
              window.clearTimeout(moduleStartupTimeout);
              window.removeEventListener(readyEvent, handleReady);
              resolve();
            };
            window.addEventListener(readyEvent, handleReady, { once: true });
            const moduleSource = String(data.js || "");
            const diagnostics = {
              length: moduleSource.length,
              imports: [...moduleSource.matchAll(/^\s*import\s+.*?from\s*["']([^"']+)["']/gm)].map((match) => match[1]),
              prefix: moduleSource.slice(0, 1800),
              suffix: moduleSource.slice(-1200),
            };
            moduleScript.addEventListener("load", () => parent.postMessage({
              type: "hudby-runtime-smoke-result", phase: "module-script-load", ok: false,
            }, "*"), { once: true });
            moduleScript.addEventListener("error", () => parent.postMessage({
              type: "hudby-runtime-smoke-result", phase: "module-script-error", ok: false,
              error: "Generated preview module emitted an error event.",
            }, "*"), { once: true });
            moduleScript.textContent = moduleSource +
              "\\n;window.dispatchEvent(new Event('" + readyEvent + "'));";
            moduleScript.onerror = () => {
              window.clearTimeout(moduleStartupTimeout);
              window.removeEventListener(readyEvent, handleReady);
              reject(new Error("Generated preview module failed to load."));
            };
            document.body.appendChild(moduleScript);
            parent.postMessage({
              type: "hudby-runtime-smoke-result",
              phase: "module-script-appended",
              ok: false,
              diagnostics,
            }, "*");
          });
          await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "rendered", ok: true, text: document.body.innerText }, "*");
        } catch (error) {
          parent.postMessage({ type: "hudby-runtime-smoke-result", ok: false, error: error?.message || String(error) }, "*");
        }
      });
    <\/script></body></html>`;

    const completed = new Promise((resolve, reject) => {
      let lastPhase = "iframe-created";
      const timeout = setTimeout(() => {
        window.removeEventListener("message", handleMessage);
        reject(new Error("Browser preview iframe timed out during " + lastPhase + "."));
      }, 45000);
      const handleMessage = (event) => {
        if (event.source !== iframe.contentWindow || event.data?.type !== "hudby-runtime-smoke-result") return;
        lastPhase = event.data.phase || (event.data.ok ? "rendered" : "runtime-error");
        if (Array.isArray(event.data.preflight)) lastPhase += ": " + JSON.stringify(event.data.preflight).slice(0, 700);
        if (event.data.diagnostics) lastPhase += ": " + JSON.stringify(event.data.diagnostics).slice(0, 4200);
        if (event.data.ok || event.data.error) {
          clearTimeout(timeout);
          window.removeEventListener("message", handleMessage);
          resolve(event.data);
        }
      };
      window.addEventListener("message", handleMessage);
    });
    iframe.addEventListener("load", () => iframe.contentWindow.postMessage({
      type: "hudby-runtime-smoke",
      html: reactBuild.html,
      js: reactBuild.js,
      css: reactBuild.css,
      importMap: reactBuild.importMap,
      reactVendor: reactBuild.reactVendor,
      env: reactBuild.env,
    }, "*"), { once: true });
    document.body.appendChild(iframe);
    const outcome = await completed;
    iframe.remove();
    if (!outcome.ok || !String(outcome.text || "").includes("HUDBY browser runtime works")) {
      throw new Error(outcome.error || "Browser preview did not render the generated React project.");
    }
    return {
      text: outcome.text,
      reactBuildMs: reactBuild.buildMs,
      reactFileCount: reactBuild.fileCount,
      reactEntryPoint: reactBuild.entryPoint,
      staticBuildMs: staticBuild.buildMs,
      staticEntryPoint: staticBuild.entryPoint,
    };
  }, runtimeUrl);

  if (runtimeErrors.length) {
    throw new Error("Browser runtime errors: " + runtimeErrors.join(" | "));
  }

  await fs.writeFile("artifacts/preview-smoke/report.json", JSON.stringify({
    preview: baseUrl,
    routes: report,
    protectedRoutes,
    runtimeSmoke,
    runtimeErrors,
  }, null, 2));

  console.log(JSON.stringify({ routes: report, protectedRoutes, runtimeSmoke, runtimeErrors }, null, 2));
} finally {
  await browser.close();
}
