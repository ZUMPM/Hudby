const JS_EXTENSIONS = [".tsx", ".ts", ".jsx", ".js", ".mjs", ".cjs"];
const RESOLVE_EXTENSIONS = [...JS_EXTENSIONS, ".json", ".css", ".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif"];
const NODE_BUILTINS = new Set([
  "assert", "async_hooks", "buffer", "child_process", "cluster", "console",
  "constants", "crypto", "dgram", "diagnostics_channel", "dns", "domain",
  "events", "fs", "http", "https", "inspector", "module", "net", "os",
  "path", "perf_hooks", "process", "punycode", "querystring", "readline",
  "repl", "stream", "string_decoder", "sys", "timers", "tls", "trace_events",
  "tty", "url", "util", "v8", "vm", "worker_threads", "zlib",
]);



function cleanPath(path) {
  return String(path || "").replace(/\\/g, "/").split("/").reduce((parts, segment) => { if (!segment || segment === ".") return parts; if (segment === "..") { parts.pop(); return parts; } parts.push(segment); return parts; }, []).join("/");
}

function dirname(path) {
  const parts = cleanPath(path).split("/");
  parts.pop();
  return parts.join("/");
}

function joinPath(left, right) {
  const parts = (String(left || "") + "/" + String(right || "")).split("/");
  const output = [];
  for (const part of parts) {
    if (!part || part === ".") continue;
    if (part === "..") output.pop();
    else output.push(part);
  }
  return output.join("/");
}

function hasExtension(path) {
  return /\.[a-z0-9]+$/i.test(path);
}

function findWorkspaceFile(path, files) {
  const normalized = cleanPath(path);
  const candidates = hasExtension(normalized)
    ? [normalized]
    : [
      normalized,
      ...RESOLVE_EXTENSIONS.map((extension) => normalized + extension),
      ...RESOLVE_EXTENSIONS.map((extension) => normalized + "/index" + extension),
    ];
  return candidates.find((candidate) => files.has(candidate)) || null;
}

export function resolvePreviewPagePath(requestedPath, files) {
  const raw = String(requestedPath || "").trim();
  const pathPart = raw.split(/[?#]/, 1)[0];
  let decoded = pathPart;
  try { decoded = decodeURIComponent(pathPart); } catch {}
  const normalized = cleanPath(decoded.replace(/^\/+/, ""));
  const candidates = [];
  if (!normalized) candidates.push("index.html");
  else if (/\.html?$/i.test(normalized)) candidates.push(normalized);
  else candidates.push(normalized + ".html", normalized + "/index.html", normalized + "/index.htm");
  return candidates.find((candidate) => files.has(candidate) && /\.html?$/i.test(candidate)) || null;
}

export function resolveHtmlPageLink(fromPath, href, files) {
  const value = String(href || "").trim();
  if (!value || value.startsWith("?") || /^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(value)) return null;
  try {
    const target = new URL(value, "https://hudby-preview.invalid/" + cleanPath(fromPath));
    if (target.origin !== "https://hudby-preview.invalid") return null;
    return resolvePreviewPagePath(target.pathname, files);
  } catch {
    return null;
  }
}

export function resolveWorkspaceImport(importer, specifier, files) {
  const request = String(specifier || "");
  if (!request || /^(?:https?:|data:|blob:|#)/i.test(request)) return null;

  let target = "";
  if (request.startsWith("@/")) {
    target = joinPath("src", request.slice(2));
  } else if (request.startsWith("/")) {
    const rootPath = cleanPath(request);
    const exactRootFile = findWorkspaceFile(rootPath, files);
    if (exactRootFile) return exactRootFile;
    if (rootPath.startsWith("src/")) target = rootPath;
    else target = joinPath("public", rootPath);
  } else if (request.startsWith("./") || request.startsWith("../")) {
    target = joinPath(dirname(importer), request);
  } else {
    return null;
  }

  return findWorkspaceFile(target, files);
}

export function getPackageName(specifier) {
  const value = String(specifier || "");
  if (!value || value.startsWith(".") || value.startsWith("/") || value.startsWith("@/") || value.startsWith("#") ||
      value.startsWith("node:") || /^(?:https?:|data:|blob:)/i.test(value)) return null;
  const parts = value.split("/");
  return value.startsWith("@") ? parts.slice(0, 2).join("/") : parts[0];
}

function normalizeVersion(value) {
  const match = String(value || "").match(/\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?/);
  return match?.[0] || "latest";
}

function getPackageVersion(packageName, manifest) {
  const dependencies = {
    ...(manifest?.dependencies && typeof manifest.dependencies === "object" ? manifest.dependencies : {}),
    ...(manifest?.devDependencies && typeof manifest.devDependencies === "object" ? manifest.devDependencies : {}),
  };
  return normalizeVersion(dependencies[packageName]);
}

function packageImportUrl(specifier, manifest) {
  const packageName = getPackageName(specifier);
  if (!packageName) return null;
  const subpath = specifier.slice(packageName.length);
  const version = getPackageVersion(packageName, manifest);
  const reactVersion = getPackageVersion("react", manifest);
  const reactDomVersion = getPackageVersion("react-dom", manifest);

  if (packageName === "react") {
    const suffix = subpath || "";
    return `https://esm.sh/react@${reactVersion}${suffix}?target=es2022`;
  }
  if (packageName === "react-dom") {
    const suffix = subpath || "";
    return `https://esm.sh/react-dom@${reactDomVersion}${suffix}?target=es2022&external=react`;
  }
  return `https://esm.sh/${packageName}@${version}${subpath}?bundle&target=es2022&external=react,react-dom`;
}

export function createImportMap(files, manifest) {
  const imports = new Set();
  const patterns = [
    /\bfrom\s*["']([^"']+)["']/g,
    /\bimport\s*["']([^"']+)["']/g,
    /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g,
    /\brequire\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const file of files.values()) {
    if (!/\.(?:[cm]?[jt]sx?)$/i.test(file.path)) continue;
    for (const pattern of patterns) {
      pattern.lastIndex = 0;
      let match;
      while ((match = pattern.exec(file.content))) {
        const specifier = match[1];
        if (getPackageName(specifier)) imports.add(specifier);
      }
    }
  }

  const importMap = {
    imports: {
      react: packageImportUrl("react", manifest),
      "react/jsx-runtime": packageImportUrl("react/jsx-runtime", manifest),
      "react/jsx-dev-runtime": packageImportUrl("react/jsx-dev-runtime", manifest),
      "react-dom": packageImportUrl("react-dom", manifest),
      "react-dom/client": packageImportUrl("react-dom/client", manifest),
    },
  };
  const dependencies = {
    ...(manifest?.dependencies && typeof manifest.dependencies === "object" ? manifest.dependencies : {}),
    ...(manifest?.devDependencies && typeof manifest.devDependencies === "object" ? manifest.devDependencies : {}),
  };
  for (const packageName of Object.keys(dependencies)) {
    if (!importMap.imports[packageName]) {
      const url = packageImportUrl(packageName, manifest);
      if (url) importMap.imports[packageName] = url;
    }
  }
  for (const specifier of imports) {
    if (!importMap.imports[specifier]) {
      const url = packageImportUrl(specifier, manifest);
      if (url) importMap.imports[specifier] = url;
    }
  }
  return importMap;
}

function inferLoader(path) {
  const extension = path.slice(path.lastIndexOf(".")).toLowerCase();
  if (extension === ".tsx") return "tsx";
  if (extension === ".ts") return "ts";
  if (extension === ".jsx") return "jsx";
  if (extension === ".json") return "json";
  if (extension === ".css") return "css";
  if ([".svg", ".png", ".jpg", ".jpeg", ".webp", ".gif", ".avif", ".woff", ".woff2", ".ttf", ".ico"].includes(extension)) return "dataurl";
  if (extension === ".txt") return "text";
  return "js";
}

function normalizeFiles(sourceFiles) {
  const files = new Map();
  for (const item of Array.isArray(sourceFiles) ? sourceFiles : []) {
    const rawPath = String(item?.path || "").replace(/\\/g, "/");
    if (rawPath.split("/").includes("..")) continue;
    const path = cleanPath(rawPath);
    if (!path || /(^|\/)(?:node_modules|\.git|dist|build|\.next|\.vercel|\.hudby)(\/|$)/i.test(path)) continue;
    if (/(^|\/)\.env(?:\.|$)/i.test(path) && path !== ".env.example") continue;
    files.set(path, { path, content: String(item?.content ?? "") });
  }
  return files;
}

function parseManifest(files) {
  try {
    return JSON.parse(files.get("package.json")?.content || "{}");
  } catch {
    return {};
  }
}

function isBrowserPublishableKey(value) {
  const key = String(value || "").trim();
  if (/^sb_publishable_[A-Za-z0-9_-]{12,}$/i.test(key)) return true;
  if (!key.startsWith("eyJ") || key.split(".").length !== 3) return false;
  try {
    const encoded = key.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
    const payload = JSON.parse(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")));
    return payload?.role === "anon";
  } catch {
    return false;
  }
}

export function getSupabasePublicEnvironment(project) {
  const integrationConfig = project?.integration_config || {};
  const activeConnectorIds = Array.isArray(project?.active_connectors)
    ? project.active_connectors
    : [];
  const config = activeConnectorIds
    .map((id) => integrationConfig[id])
    .find((item) =>
      item?.provider_id === "supabase" &&
      item?.resource_status === "ready" &&
      /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(String(item?.resource_project_url || "")) &&
      isBrowserPublishableKey(item?.resource_publishable_key)
    );
  if (!config) return {};
  const url = String(config.resource_project_url).trim();
  const key = String(config.resource_publishable_key).trim();
  return {
    VITE_SUPABASE_URL: url,
    VITE_SUPABASE_ANON_KEY: key,
    VITE_SUPABASE_PUBLISHABLE_KEY: key,
  };
}

function relativeWorkspacePath(fromFile, targetPath) {
  const from = dirname(fromFile).split("/").filter(Boolean);
  const to = cleanPath(targetPath).split("/").filter(Boolean);
  let common = 0;
  while (common < from.length && common < to.length && from[common] === to[common]) common++;
  const parts = [
    ...Array(from.length - common).fill(".."),
    ...to.slice(common),
  ];
  const relative = parts.join("/") || ".";
  return relative.startsWith(".") ? relative : "./" + relative;
}

function prepareReactHtml(files) {
  const htmlFile = files.get("index.html")?.content ||
    "<!doctype html><html lang='en'><head><meta charset='UTF-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>HUDBY Preview</title></head><body><div id='root'></div></body></html>";
  const document = new DOMParser().parseFromString(htmlFile, "text/html");
  const linkedStyles = [];
  document.querySelectorAll("script").forEach((script) => script.remove());
  for (const link of Array.from(document.querySelectorAll("link[rel='stylesheet']"))) {
    const href = link.getAttribute("href") || "";
    if (!/^(?:https?:|data:|\/\/)/i.test(href)) {
      const path = resolveHtmlFile("index.html", href, files);
      if (!path) throw new Error("The React entry HTML references a missing stylesheet: " + href);
      linkedStyles.push(path);
      link.remove();
    }
  }
  if (!document.getElementById("root")) {
    const root = document.createElement("div");
    root.id = "root";
    document.body.append(root);
  }
  return { html: document.documentElement.outerHTML, linkedStyles };
}

function resolveHtmlFile(fromPath, href, files) {
  if (!href || /^(?:https?:|data:|blob:|\/\/|#)/i.test(href)) return null;
  if (href.startsWith("/")) {
    const exactRootFile = findWorkspaceFile(cleanPath(href), files);
    if (exactRootFile) return exactRootFile;
  }
  const relative = href.startsWith("./") || href.startsWith("../") || href.startsWith("@/") || href.startsWith("/")
    ? href
    : "./" + href;
  return resolveWorkspaceImport(fromPath, relative, files);
}

function prepareStaticHtml(files, htmlPath = "index.html") {
  const htmlFile = files.get(htmlPath)?.content;
  if (typeof htmlFile !== "string") throw new Error("The preview page could not be found in the workspace: " + htmlPath);
  const document = new DOMParser().parseFromString(htmlFile, "text/html");
  const styles = [];
  const scripts = [];
  const externalScripts = [];

  for (const anchor of Array.from(document.querySelectorAll("a[href]"))) {
    const routePath = resolveHtmlPageLink(htmlPath, anchor.getAttribute("href"), files);
    if (routePath) anchor.setAttribute("data-hudby-route", routePath);
  }

  for (const link of Array.from(document.querySelectorAll("link[rel='stylesheet']"))) {
    const path = resolveHtmlFile(htmlPath, link.getAttribute("href"), files);
    if (path) {
      styles.push(`@import "./${path}";`);
      link.remove();
    } else if (link.getAttribute("href") && !/^(?:https?:|data:|\/\/)/i.test(link.getAttribute("href"))) {
      throw new Error(`The static entry HTML references a missing stylesheet: ${link.getAttribute("href")}`);
    }
  }

  for (const script of Array.from(document.querySelectorAll("script"))) {
    const src = script.getAttribute("src");
    if (src) {
      const path = resolveHtmlFile(htmlPath, src, files);
      if (path) {
        scripts.push(files.get(path).content);
        script.remove();
      } else if (/^(?:https?:|data:|blob:|\/\/)/i.test(src)) {
        externalScripts.push({
          src,
          type: script.getAttribute("type") || "text/javascript",
          async: script.hasAttribute("async"),
          defer: script.hasAttribute("defer"),
        });
        script.remove();
      } else {
        throw new Error(`The static entry HTML references a missing script: ${src}`);
      }
    } else {
      if (script.textContent?.trim()) scripts.push(script.textContent);
      script.remove();
    }
  }

  const inlineStyles = Array.from(document.querySelectorAll("style")).map((style) => style.textContent || "");
  const cssContent = [...styles, ...inlineStyles].join("\n");
  const jsContent = scripts.join("\n;\n");
  return {
    html: document.documentElement.outerHTML,
    cssContent,
    jsContent,
    externalScripts,
  };
}

function chooseReactEntry(files) {
  return [
    "src/main.tsx", "src/main.jsx", "src/main.ts", "src/main.js",
    "src/index.tsx", "src/index.jsx", "src/index.ts", "src/index.js",
  ].find((path) => files.has(path)) || null;
}

export function rewriteReactRouterImports(source) {
  return String(source || "").replace(
    /(\bimport\s*\{)([^}]*)(\}\s*from\s*["']react-router-dom["'])/g,
    (_statement, prefix, bindings, suffix) => {
      const rewritten = bindings
        .replace(/\bBrowserRouter\s+as\s+([A-Za-z_$][\w$]*)/g, "MemoryRouter as $1")
        .replace(/\bBrowserRouter\b(?=\s*(?:,|$))/g, "MemoryRouter as BrowserRouter")
        .replace(/\bcreateBrowserRouter\s+as\s+([A-Za-z_$][\w$]*)/g, "createMemoryRouter as $1")
        .replace(/\bcreateBrowserRouter\b(?=\s*(?:,|$))/g, "createMemoryRouter as createBrowserRouter");
      return prefix + rewritten + suffix;
    },
  );
}

function makePlugin(files, manifest) {
  return {
    name: "hudby-browser-workspace",
    setup(build) {
      build.onResolve({ filter: /.*/ }, (args) => {
        const request = String(args.path || "");
        if (/^(?:https?:|data:|blob:)/i.test(request)) return { path: request, external: true };
        const packageName = getPackageName(request);
        if (request.startsWith("node:") || NODE_BUILTINS.has(request) || (packageName && NODE_BUILTINS.has(packageName))) {
          return { errors: [{ text: `The browser preview cannot run Node.js built-in module "${request}". Use browser APIs or a Supabase Edge Function for privileged server work.` }] };
        }

        let localPath = null;
        if (args.kind === "entry-point" && request.startsWith("/workspace/")) {
          localPath = findWorkspaceFile(request.slice("/workspace/".length), files);
        } else {
          localPath = resolveWorkspaceImport(args.importer.replace(/^\/workspace\//, ""), request, files);
        }
        if (localPath) return { path: "/workspace/" + localPath, namespace: "hudby-workspace" };

        if (request.startsWith(".") || request.startsWith("@/") || request.startsWith("/")) {
          return { errors: [{ text: `Cannot resolve workspace import "${request}" from ${args.importer || "the entry point"}.` }] };
        }
        if (packageName && request.endsWith(".css")) {
          return { path: request, namespace: "hudby-package-css" };
        }
        if (packageName) return { path: request, external: true };
        return undefined;
      });

      build.onLoad({ filter: /.*/, namespace: "hudby-package-css" }, (args) => {
        const packageName = getPackageName(args.path);
        const version = getPackageVersion(packageName, manifest);
        const subpath = args.path.slice(packageName.length);
        const url = `https://cdn.jsdelivr.net/npm/${packageName}@${version}${subpath}`;
        return { contents: `@import url(${JSON.stringify(url)});`, loader: "css" };
      });

      build.onLoad({ filter: /.*/, namespace: "hudby-workspace" }, (args) => {
        const path = cleanPath(args.path.replace(/^\/workspace\//, ""));
        const file = files.get(path);
        if (!file) return { errors: [{ text: `Workspace file not found: ${path}` }] };
        let contents = file.content;
        if (/\.(?:[cm]?[jt]sx?)$/i.test(path)) {
          if (/\bimport\.meta\.glob\s*\(/.test(contents)) {
            return { errors: [{ text: "Vite import.meta.glob is not supported in the browser preview yet. Replace it with explicit imports so the project remains portable." }] };
          }
          contents = rewriteReactRouterImports(contents);
          contents = contents.replace(/\bimport\.meta\.env\b/g, "globalThis.__HUDBY_ENV__");
        }
        if (/\.css$/i.test(path)) {
          contents = contents
            .replace(/^\s*@tailwind\s+(?:base|components|utilities)\s*;?\s*$/gm, "")
            .replace(/^\s*@import\s+["']tailwindcss(?:\/[^"']*)?["'];?\s*$/gm, "");
        }
        return {
          contents,
          loader: inferLoader(path),
          resolveDir: "/workspace/" + dirname(path),
        };
      });
    },
  };
}

/** @type {Promise<any> | null} */
let esbuildPromise = null;

async function getEsbuild() {
  if (!esbuildPromise) {
    esbuildPromise = (async () => {
      const [{ default: wasmURL }, esbuild] = await Promise.all([
        import("esbuild-wasm/esbuild.wasm?url"),
        import("esbuild-wasm"),
      ]);
      await esbuild.initialize({ wasmURL });
      return esbuild;
    })().catch((error) => {
      esbuildPromise = null;
      throw error;
    });
  }
  return await esbuildPromise;
}

let previewReactVendorPromise = null;

async function loadPreviewReactVendor() {
  if (!previewReactVendorPromise) {
    const vendorUrl = new URL(
      `${import.meta.env.BASE_URL}preview-react-vendor.js`,
      window.location.origin,
    );
    previewReactVendorPromise = fetch(vendorUrl, {
      credentials: "same-origin",
      cache: "force-cache",
    }).then(async (response) => {
      if (!response.ok) return "";
      return await response.text();
    }).catch(() => "");
  }
  return await previewReactVendorPromise;
}

export function rewriteReactCoreImports(source) {
  const vendor = "globalThis.__HUDBY_REACT_VENDOR__";
  return String(source || "")
    .replace(
      /^\s*import\s+(.+?)\s+from\s+["'](react(?:\/[^"']*)?|react-dom(?:\/[^"']*)?)["'];?\s*$/gm,
      (statement, bindings, specifier) => {
        const declarations = [];
        const defaultImport = bindings.match(/^([A-Za-z_$][\w$]*)\s*(?:,|$)/);
        const namespaceImport = bindings.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)/);
        const namedImport = bindings.match(/\{([^}]*)$/);
        const defaultMember = specifier.startsWith("react-dom/client")
          ? "ReactDOMClient"
          : specifier.startsWith("react-dom")
            ? "ReactDOM"
            : "default";
        if (defaultImport) {
          declarations.push("const " + defaultImport[1] + " = " + vendor + "." + defaultMember + ";");
        }
        if (namespaceImport) {
          declarations.push("const " + namespaceImport[1] + " = " + vendor + "." + defaultMember + ";");
        }
        if (namedImport) {
          const names = namedImport[1]
            .split(",")
            .map((name) => name.trim())
            .filter(Boolean)
            .map((name) => name.replace(/\s+as\s+/, ": "))
            .join(", ");
          declarations.push("const { " + names + " } = " + vendor + ";");
        }
        return declarations.join("\n");
      },
    )
    .replace(
      /^\s*import\s+["'](?:react(?:\/[^"']*)?|react-dom(?:\/[^"']*)?)["'];?\s*$/gm,
      "",
    );
}

function findStaticImportEnd(source, start) {
  let quote = "";
  let escaped = false;
  for (let index = start; index < source.length; index++) {
    const character = source[index];
    if (quote) {
      if (escaped) escaped = false;
      else if (character === "\\") escaped = true;
      else if (character === quote) quote = "";
      continue;
    }
    if (character === "'" || character === '"') {
      quote = character;
      continue;
    }
    if (character === ";") return index + 1;
  }
  throw new Error("The browser preview compiler emitted an unterminated static import.");
}

export function deferBrowserModuleExecution(source) {
  const code = String(source || "");
  const importRanges = [];
  let index = 0;
  let quote = "";
  let escaped = false;
  let lineComment = false;
  let blockComment = false;

  // esbuild can emit external static imports between bundled module sections,
  // not only at the beginning. Scan line-start imports while skipping strings
  // and comments so examples inside user code aren't accidentally extracted.
  while (index < code.length) {
    const character = code[index];
    const next = code[index + 1] || "";

    if (lineComment) {
      if (character === "\\n") lineComment = false;
      index++;
      continue;
    }
    if (blockComment) {
      if (character === "*" && next === "/") {
        blockComment = false;
        index += 2;
      } else {
        index++;
      }
      continue;
    }
    if (quote) {
      if (escaped) escaped = false;
      else if (character === "\\\\") escaped = true;
      else if (character === quote) quote = "";
      index++;
      continue;
    }
    if (character === "/" && next === "/") {
      lineComment = true;
      index += 2;
      continue;
    }
    if (character === "/" && next === "*") {
      blockComment = true;
      index += 2;
      continue;
    }
    if (character === "'" || character === '"' || character === "`") {
      quote = character;
      index++;
      continue;
    }

    if (character === "i" && code.startsWith("import", index)) {
      const lineStart = code.lastIndexOf("\\n", index - 1) + 1;
      const prefix = code.slice(lineStart, index);
      const following = code[index + 6] || "";
      if (!prefix.trim() && /\\s/.test(following)) {
        const end = findStaticImportEnd(code, index);
        importRanges.push([index, end]);
        index = end;
        continue;
      }
    }
    index++;
  }

  let body = code;
  for (let index = importRanges.length - 1; index >= 0; index--) {
    const [start, end] = importRanges[index];
    body = body.slice(0, start) + body.slice(end);
  }

  body = body.replace(/^\s*export\s*\{[\s\S]*?$;?\s*$/gm, "");
  if (/^\s*export\s/m.test(body)) {
    throw new Error("The browser preview entry contains unsupported top-level exports. Keep exports in imported modules, not the application entry file.");
  }

  const imports = importRanges.map(([start, end]) => code.slice(start, end)).join("\n");
  return imports + (imports ? "\n" : "") + "globalThis.__HUDBY_PREVIEW_MOUNT__ = async () => {\n" + body + "\n};";
}

export async function buildBrowserPreview(project, sourceFiles, requestedPage = "index.html") {
  const files = normalizeFiles(sourceFiles);
  const manifest = parseManifest(files);
  const framework = String(project?.framework || "").toLowerCase();
  const reactEntry = chooseReactEntry(files);
  const isReact = Boolean(reactEntry) ||
    /\breact\b/i.test(framework) ||
    Boolean(manifest.dependencies?.react || manifest.devDependencies?.react);
  let entryPoint = reactEntry;
  let html;
  let externalScripts = [];
  let previewPage = "index.html";
  let tailwind = false;

  for (const file of files.values()) {
    if (/\.css$/i.test(file.path) && /@tailwind\s+(?:base|components|utilities)/.test(file.content)) tailwind = true;
  }
  if (manifest.dependencies?.tailwindcss || manifest.devDependencies?.tailwindcss) tailwind = true;

  if (isReact) {
    if (!entryPoint) {
      const appPath = ["src/App.tsx", "src/App.jsx", "src/App.ts", "src/App.js", "App.tsx", "App.jsx", "App.ts", "App.js"]
        .find((path) => files.has(path));
      if (!appPath) throw new Error("This React workspace needs a src/main.tsx or src/App.tsx entry file before it can be previewed.");
      entryPoint = "src/__hudby_preview_entry__.tsx";
      files.set(entryPoint, {
        path: entryPoint,
        content: `import React from "react";
import { createRoot } from "react-dom/client";
import App from "${appPath.startsWith("src/") ? "./" + appPath.slice(4).replace(/\.(?:tsx?|jsx?)$/i, "") : "../" + appPath.replace(/\.(?:tsx?|jsx?)$/i, "")}";
${files.has("src/index.css") ? 'import "./index.css";' : ""}
const root = createRoot(document.getElementById("root"));
root.render(React.createElement(App));`,
      });
    }
    const preparedHtml = prepareReactHtml(files);
    html = preparedHtml.html;
    if (preparedHtml.linkedStyles.length) {
      const stylesPath = "src/__hudby_preview_styles__.css";
      files.set(stylesPath, {
        path: stylesPath,
        content: preparedHtml.linkedStyles
          .map((path) => `@import ${JSON.stringify(relativeWorkspacePath(stylesPath, path))};`)
          .join("\n"),
      });
      const originalEntry = entryPoint;
      entryPoint = "src/__hudby_preview_wrapper__.tsx";
      files.set(entryPoint, {
        path: entryPoint,
        content: `import "./__hudby_preview_styles__.css";\nimport "./${originalEntry.slice(4)}";`,
      });
    }
  } else {
    previewPage = resolvePreviewPagePath(requestedPage, files);
    if (!previewPage) throw new Error("The requested preview page does not exist in this workspace: " + String(requestedPage || "/"));
    const prepared = prepareStaticHtml(files, previewPage);
    html = prepared.html;
    externalScripts = prepared.externalScripts;
    entryPoint = "__hudby_preview_entry__.js";
    files.set("__hudby_preview_styles__.css", {
      path: "__hudby_preview_styles__.css",
      content: prepared.cssContent,
    });
    files.set(entryPoint, {
      path: entryPoint,
      content: `import "./__hudby_preview_styles__.css";\n${prepared.jsContent}`,
    });
  }

  const esbuild = await getEsbuild();
  const publicEnv = {
    DEV: true,
    PROD: false,
    MODE: "development",
    BASE_URL: "/",
    ...getSupabasePublicEnvironment(project),
  };
  const importMap = createImportMap(files, manifest);
  const startedAt = performance.now();
  let result;
  try {
    result = await esbuild.build({
      entryPoints: ["/workspace/" + entryPoint],
      bundle: true,
      write: false,
      outdir: "/dist",
      entryNames: "preview",
      assetNames: "assets/[name]-[hash]",
      format: "esm",
      platform: "browser",
      target: ["es2020"],
      jsx: "automatic",
      define: { "process.env.NODE_ENV": '"development"' },
      loader: {
        ".svg": "dataurl",
        ".png": "dataurl",
        ".jpg": "dataurl",
        ".jpeg": "dataurl",
        ".webp": "dataurl",
        ".gif": "dataurl",
        ".avif": "dataurl",
        ".woff": "dataurl",
        ".woff2": "dataurl",
        ".ttf": "dataurl",
        ".ico": "dataurl",
      },
      plugins: [makePlugin(files, manifest)],
      logLevel: "silent",
    });
  } catch (error) {
    const messages = Array.isArray(error?.errors)
      ? await esbuild.formatMessages(error.errors, { kind: "error", color: false })
      : [];
    throw new Error((messages.join("\n") || error?.message || "The browser build failed.").slice(0, 5000));
  }

  const jsFile = result.outputFiles.find((file) => file.path.endsWith(".js"));
  const cssFile = result.outputFiles.find((file) => file.path.endsWith(".css"));
  if (!jsFile) throw new Error("The browser compiler did not produce a JavaScript entry bundle.");
  // Keep React and ReactDOM on the versions declared by the generated workspace
  // manifest. Rewriting these imports to HUDBY's bundled React 18 vendor caused
  // React 19 projects to run against a mismatched renderer/runtime in preview.
  const deferredPreviewJs = deferBrowserModuleExecution(jsFile.text);
  return {
    html,
    js: deferredPreviewJs,
    css: cssFile?.text || "",
    importMap,
    externalScripts,
    tailwind,
    env: publicEnv,
    fileCount: files.size,
    buildMs: Math.round(performance.now() - startedAt),
    entryPoint,
    routePath: previewPage,
    pages: isReact ? [] : [...files.keys()].filter((path) => /\.html?$/i.test(path)).sort(),
  };
}
