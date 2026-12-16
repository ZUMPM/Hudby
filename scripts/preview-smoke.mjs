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
  // The active /code route is CodeV2, which does not ship the legacy Code.jsx
  // browser compiler. Only run this browser-level check if that legacy module
  // is actually part of the production bundle; its helpers remain unit-tested.
  let runtimeSmoke = {
    skipped: "Active CodeV2 does not ship the legacy browserCodeRuntime module; code-workspace unit tests cover its helpers.",
  };
  if (runtimeAsset) {
  const runtimeUrl = new URL(`/assets/${runtimeAsset}`, baseUrl).toString();
  runtimeSmoke = await page.evaluate(async (moduleUrl) => {
    const runtime = await import(moduleUrl);
    const files = [
      { path: "package.json", content: JSON.stringify({ dependencies: { react: "19.1.0", "react-dom": "19.1.0", "react-router-dom": "7.6.0" } }) },
      { path: "index.html", content: "<!doctype html><html><head><title>Runtime smoke</title><link rel='stylesheet' href='/src/index.css'></head><body><div id='root'></div></body></html>" },
      { path: "src/main.tsx", content: "import { StrictMode } from 'react'; import { createRoot } from 'react-dom/client'; import { BrowserRouter } from 'react-router-dom'; import App from './App'; createRoot(document.getElementById('root')!).render(<StrictMode><BrowserRouter><App /></BrowserRouter></StrictMode>);" },
      { path: "src/App.tsx", content: "import { Link, Route, Routes } from 'react-router-dom'; export default function App(){ return <main><h1>HUDBY browser runtime works</h1><Link data-testid='about-link' to='/about'>About</Link><Routes><Route path='/' element={<p>Home route rendered</p>} /><Route path='/about' element={<p>About route navigation works</p>} /></Routes></main>; }" },
      { path: "src/index.css", content: "body { margin: 0; color: #111827; }" },
    ];
    const reactBuild = await runtime.buildBrowserPreview({ framework: "React + Vite + TypeScript" }, files);
    const appReactImports = [...reactBuild.js.matchAll(/\b(?:from|import)\s*["'](react(?:\/[^"']*)?|react-dom(?:\/[^"']*)?)["']/g)].map((match) => match[1]);
    if (!reactBuild.js || !reactBuild.importMap?.imports?.react || !reactBuild.importMap?.imports?.["react-dom/client"] || !reactBuild.importMap.imports.react.includes("react@19.1.0") || !reactBuild.importMap.imports["react-dom/client"].includes("react-dom@19.1.0/client") || !appReactImports.includes("react/jsx-runtime") || !appReactImports.includes("react-dom/client") || !reactBuild.css.includes("margin")) {
      throw new Error("Browser compiler did not emit app-version-pinned React/ReactDOM import maps, external core imports, compiled JS and CSS. Imports: " + appReactImports.join(", "));
    }
    const staticBuild = await runtime.buildBrowserPreview({ framework: "Static HTML/CSS/JS" }, [
      { path: "index.html", content: "<!doctype html><html><head><link rel='stylesheet' href='styles.css'></head><body><main id='app'><h1>Static smoke</h1></main><script src='script.js'></script></body></html>" },
      { path: "styles.css", content: "main { padding: 24px; color: #123456; }" },
      { path: "script.js", content: "document.querySelector('h1').dataset.preview = 'ready';" },
      { path: "about.html", content: "<!doctype html><html><head><title>About page smoke</title><link rel='stylesheet' href='styles.css'></head><body><main id='app'><h1>Distinct about page</h1></main><script src='script.js'></script></body></html>" },
    ]);
    const aboutBuild = await runtime.buildBrowserPreview({ framework: "Static HTML/CSS/JS" }, [
      { path: "index.html", content: "<!doctype html><html><head><link rel='stylesheet' href='styles.css'></head><body><main id='app'><h1>Static smoke</h1></main><script src='script.js'></script></body></html>" },
      { path: "styles.css", content: "main { padding: 24px; color: #123456; }" },
      { path: "script.js", content: "document.querySelector('h1').dataset.preview = 'ready';" },
      { path: "about.html", content: "<!doctype html><html><head><title>About page smoke</title><link rel='stylesheet' href='styles.css'></head><body><main id='app'><h1>Distinct about page</h1></main><script src='script.js'></script></body></html>" },
    ], "about.html");
    if (!staticBuild.js || !staticBuild.css.includes("padding") || !staticBuild.html.includes("Static smoke") || aboutBuild.routePath !== "about.html" || !aboutBuild.html.includes("Distinct about page") || !aboutBuild.css.includes("padding")) {
      throw new Error("Browser compiler did not build static HTML/CSS/JS and resolve a distinct multi-page route.");
    }

    const iframe = document.createElement("iframe");
    iframe.setAttribute("sandbox", "allow-scripts");
    iframe.style.cssText = "position:fixed;left:0;top:0;width:800px;height:600px;opacity:0;pointer-events:none;z-index:-1";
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
          for (const specifier of ["react", "react/jsx-runtime", "react-dom/client", "react-router-dom"]) {
            parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "package-import-start:" + specifier, ok: false }, "*");
            await import(specifier);
            parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "package-import-ready:" + specifier, ok: false }, "*");
          }
          const style = document.createElement("style");
          style.textContent = data.css || "";
          document.head.appendChild(style);
          parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "module-import-start", ok: false }, "*");
          const moduleSource = String(data.js || "");
          const moduleUrl = URL.createObjectURL(new Blob([moduleSource], { type: "text/javascript" }));
          delete globalThis.__HUDBY_PREVIEW_MOUNT__;
          parent.postMessage({
            type: "hudby-runtime-smoke-result",
            phase: "module-source",
            diagnostics: {
              source: moduleSource,
              length: moduleSource.length,
              importLines: moduleSource.split("\\n").filter((line) => /\\bimport\\b/.test(line)),
            },
          }, "*");
          let moduleStartupTimeout;
          try {
            await Promise.race([
              (async () => {
                await import(moduleUrl);
                parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "module-import-complete", ok: false }, "*");
                const mount = globalThis.__HUDBY_PREVIEW_MOUNT__;
                if (typeof mount !== "function") throw new Error("The browser compiler did not provide a preview mount function.");
                parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "react-render-start", ok: false }, "*");
                await mount();
                parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "react-render-complete", ok: false }, "*");
              })(),
              new Promise((_, reject) => {
                moduleStartupTimeout = window.setTimeout(() => reject(
                  new Error("Generated workspace module or React mount did not finish within 30 seconds.")
                ), 30000);
              }),
            ]);
          } finally {
            window.clearTimeout(moduleStartupTimeout);
            delete globalThis.__HUDBY_PREVIEW_MOUNT__;
            URL.revokeObjectURL(moduleUrl);
          }
          await new Promise((resolve, reject) => {
            const timeout = window.setTimeout(() => {
              observer.disconnect();
              reject(new Error("React root did not commit the expected home route within 10 seconds."));
            }, 10000);
            const observer = new MutationObserver(() => {
              if (document.body.innerText.includes("HUDBY browser runtime works") && document.body.innerText.includes("Home route rendered")) {
                window.clearTimeout(timeout);
                observer.disconnect();
                resolve();
              }
            });
            observer.observe(document.body, { childList: true, subtree: true, characterData: true });
            if (document.body.innerText.includes("HUDBY browser runtime works") && document.body.innerText.includes("Home route rendered")) {
              window.clearTimeout(timeout);
              observer.disconnect();
              resolve();
            }
          });
          const aboutLink = document.querySelector('[data-testid="about-link"]');
          if (!aboutLink) throw new Error("The generated multi-page React app did not render its internal navigation link.");
          aboutLink.click();
          await new Promise((resolve, reject) => {
            const timeout = window.setTimeout(() => {
              observer.disconnect();
              reject(new Error("React Router did not navigate to the About route within 10 seconds."));
            }, 10000);
            const observer = new MutationObserver(() => {
              if (document.body.innerText.includes("About route navigation works")) {
                window.clearTimeout(timeout);
                observer.disconnect();
                resolve();
              }
            });
            observer.observe(document.body, { childList: true, subtree: true, characterData: true });
            if (document.body.innerText.includes("About route navigation works")) {
              window.clearTimeout(timeout);
              observer.disconnect();
              resolve();
            }
          });
          parent.postMessage({ type: "hudby-runtime-smoke-result", phase: "rendered", ok: true, text: document.body.innerText }, "*");
        } catch (error) {
          parent.postMessage({ type: "hudby-runtime-smoke-result", ok: false, error: error?.message || String(error), stack: String(error?.stack || "").slice(0, 5000) }, "*");
        }
      });
    <\/script></body></html>`;

    const completed = new Promise((resolve, reject) => {
      let lastPhase = "iframe-created";
      let lastDiagnostics = null;
      const timeout = setTimeout(() => {
        window.removeEventListener("message", handleMessage);
        reject(new Error("Browser preview iframe timed out during " + lastPhase + (lastDiagnostics ? "; diagnostics: " + JSON.stringify(lastDiagnostics).slice(0, 5000) : "") + "."));
      }, 45000);
      const handleMessage = (event) => {
        if (event.source !== iframe.contentWindow || event.data?.type !== "hudby-runtime-smoke-result") return;
        lastPhase = event.data.phase || (event.data.ok ? "rendered" : "runtime-error");
        if (Array.isArray(event.data.preflight)) lastPhase += ": " + JSON.stringify(event.data.preflight).slice(0, 700);
        if (event.data.diagnostics) {
          lastDiagnostics = event.data.diagnostics;
          lastPhase += ": " + JSON.stringify(event.data.diagnostics).slice(0, 4200);
        }
        if (event.data.ok || event.data.error) {
          clearTimeout(timeout);
          window.removeEventListener("message", handleMessage);
          resolve({ ...event.data, phase: lastPhase, diagnostics: lastDiagnostics });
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
      throw new Error((outcome.error || "Browser preview did not render the generated React project.") + (outcome.stack ? "\\n" + outcome.stack : "") + (outcome.diagnostics ? "\\nphase: " + outcome.phase + "\\ndiagnostics: " + JSON.stringify(outcome.diagnostics).slice(0, 5000) : ""));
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
  }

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
