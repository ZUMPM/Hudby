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

  if (runtimeErrors.length) {
    throw new Error("Browser runtime errors: " + runtimeErrors.join(" | "));
  }

  await fs.writeFile("artifacts/preview-smoke/report.json", JSON.stringify({
    preview: baseUrl,
    routes: report,
    protectedRoutes,
    runtimeErrors,
  }, null, 2));

  console.log(JSON.stringify({ routes: report, protectedRoutes, runtimeErrors }, null, 2));
} finally {
  await browser.close();
}
