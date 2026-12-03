import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, Loader2, RefreshCw, Monitor, ExternalLink } from "lucide-react";

const SANDPACK_VERSION = "2.20.0";

function normalizePreviewPath(path) {
  return "/" + String(path || "").replace(/^\/+/, "").replace(/\\/g, "/");
}

function rewritePreviewAliases(content, path) {
  const directory = path.split("/").slice(0, -1);
  return String(content || "")
    .replace(/(["'])@\/([^"']+)\1/g, (_match, quote, target) => {
      const targetParts = target.split("/");
      const resolved = [...directory];
      for (const part of targetParts) {
        if (!part || part === ".") continue;
        if (part === "..") resolved.pop();
        else resolved.push(part);
      }
      let common = 0;
      while (common < directory.length && common < resolved.length && directory[common] === resolved[common]) common++;
      const relative = [
        ...Array(directory.length - common).fill(".."),
        ...resolved.slice(common),
      ].join("/") || ".";
      return quote + (relative.startsWith(".") ? relative : "./" + relative) + quote;
    })
    .replace(/\bimport\.meta\.env\b/g, "globalThis.__HUDBY_ENV__");
}

function buildPreviewSetup(project, files) {
  const source = Array.isArray(files) ? files : [];
  const byPath = new Map(source.map((file) => [String(file.path || "").replace(/^\/+/, ""), String(file.content ?? "")]));
  const packageFile = byPath.get("package.json");
  let manifest = {};
  try { manifest = packageFile ? JSON.parse(packageFile) : {}; } catch { manifest = {}; }

  const framework = String(project?.framework || "").toLowerCase();
  const reactEntry = ["src/main.tsx", "src/main.jsx", "src/main.ts", "src/main.js", "src/index.tsx", "src/index.jsx", "src/index.ts", "src/index.js"]
    .find((path) => byPath.has(path));
  const isReact = Boolean(reactEntry) || /react|vite|typescript/.test(framework);
  const template = isReact ? "react" : "vanilla";
  const previewFiles = {};

  for (const [path, rawContent] of byPath.entries()) {
    if (
      path === "package.json" ||
      /(^|\/)(?:node_modules|\.git|dist|build|\.next|\.vercel|\.hudby)(\/|$)/i.test(path) ||
      /^(?:vite|webpack|next)\.config\./i.test(path) ||
      /^(?:tsconfig(?:\.node)?\.json|postcss\.config\.[cm]?js|tailwind\.config\.[cm]?[jt]s|components\.json|eslint\.config\.[cm]?[jt]s)$/.test(path) ||
      /^\.env(?:\.|$)/i.test(path)
    ) continue;

    let content = rawContent;
    if (/\.(?:[jt]sx?)$/i.test(path)) content = rewritePreviewAliases(content, path);
    if (/\.css$/i.test(path)) {
      content = content
        .replace(/^\s*@tailwind\s+(?:base|components|utilities)\s*;?\s*$/gm, "")
        .replace(/^\s*@import\s+["']tailwindcss(?:\/[^"']*)?["'];?\s*$/gm, "");
    }
    previewFiles[normalizePreviewPath(path)] = { code: content };
  }

  if (isReact && !reactEntry) {
    const appPath = ["src/App.tsx", "src/App.jsx", "src/App.ts", "src/App.js", "App.tsx", "App.jsx", "App.ts", "App.js"]
      .find((path) => byPath.has(path));
    if (appPath) {
      const relative = "./" + appPath.replace(/^src\//, "").replace(/\.(?:tsx?|jsx?)$/i, "");
      previewFiles["/src/index.js"] = {
        code: "import React from 'react'; import { createRoot } from 'react-dom/client'; import App from '" + relative + "'; import './index.css'; createRoot(document.getElementById('root')).render(React.createElement(App));",
      };
    }
  }

  if (!isReact && !previewFiles["/index.html"]) {
    previewFiles["/index.html"] = { code: "<!doctype html><html><head><meta charset='UTF-8'><meta name='viewport' content='width=device-width,initial-scale=1'><title>HUDBY Preview</title></head><body><main id='app'></main></body></html>" };
  }

  const dependencies = {
    ...(manifest.dependencies && typeof manifest.dependencies === "object" ? manifest.dependencies : {}),
    ...(manifest.devDependencies && typeof manifest.devDependencies === "object" ? manifest.devDependencies : {}),
  };
  for (const name of ["react", "react-dom", "vite", "@vitejs/plugin-react", "typescript", "tailwindcss", "postcss", "autoprefixer", "eslint"]) delete dependencies[name];

  const usesTailwind = source.some((file) => /@tailwind\s+(?:base|components|utilities)/.test(String(file.content || ""))) ||
    Boolean(dependencies.tailwindcss);
  const externalResources = usesTailwind ? ["https://cdn.tailwindcss.com"] : [];
  const publicConfig = {
    DEV: true,
    PROD: false,
    MODE: "development",
    BASE_URL: "/",
    ...(project?.source_settings?.public_env && typeof project.source_settings.public_env === "object" ? project.source_settings.public_env : {}),
  };

  return {
    template,
    files: previewFiles,
    customSetup: {
      ...(isReact && reactEntry ? { entry: normalizePreviewPath(reactEntry) } : {}),
      dependencies,
    },
    externalResources,
    publicConfig,
    sourceCount: Object.keys(previewFiles).length,
  };
}

function createPreviewDocument(setup) {
  const payload = JSON.stringify(setup).replace(/</g, "\\u003c");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>HUDBY Local Preview</title>
<style>
html,body,#root{width:100%;height:100%;margin:0;background:#fff;color:#111827;font-family:Inter,ui-sans-serif,system-ui,sans-serif}
body{overflow:hidden}
#root{display:flex;flex-direction:column}
#boot{padding:18px;color:#6b7280;font-size:13px}
.sp-wrapper,.sp-layout,.sp-preview-container{height:100%!important;min-height:100%!important}
</style>
</head>
<body>
<div id="root"><div id="boot">Starting isolated browser preview…</div></div>
<script>globalThis.__HUDBY_ENV__=${JSON.stringify(setup.publicConfig).replace(/</g,"\\u003c")};</script>
<script type="importmap">
{"imports":{
"react":"https://esm.sh/react@18.3.1",
"react-dom":"https://esm.sh/react-dom@18.3.1",
"react-dom/client":"https://esm.sh/react-dom@18.3.1/client?external=react",
"@codesandbox/sandpack-react":"https://esm.sh/@codesandbox/sandpack-react@${SANDPACK_VERSION}?external=react,react-dom"
}}
</script>
<script type="module">
const setup=${payload};
try {
  const React=await import("react");
  const {createRoot}=await import("react-dom/client");
  const {SandpackProvider,SandpackLayout,SandpackPreview}=await import("@codesandbox/sandpack-react");
  const options={
    layout:"preview",
    showEditor:false,
    showNavigator:true,
    showTabs:false,
    showConsoleButton:true,
    showOpenInCodeSandbox:false,
    showRefreshButton:true,
    autorun:true,
    initMode:"immediate",
    recompileMode:"delayed",
    externalResources:setup.externalResources
  };
  const root=createRoot(document.getElementById("root"));
  root.render(React.createElement(SandpackProvider,{
    template:setup.template,
    files:setup.files,
    customSetup:setup.customSetup,
    options,
    theme:"dark"
  },React.createElement(SandpackLayout,null,React.createElement(SandpackPreview,{
    showNavigator:true,
    showRefreshButton:true,
    showOpenInCodeSandbox:false
  }))));
  parent.postMessage({type:"hudby-preview-status",status:"running",fileCount:setup.sourceCount},"*");
} catch(error) {
  const message=String(error?.message||error||"Preview failed").slice(0,1200);
  document.getElementById("root").innerHTML="<div style='padding:20px;color:#b91c1c;font:13px/1.6 system-ui'><strong>Preview could not start</strong><p></p></div>";
  document.querySelector("#root p").textContent=message;
  parent.postMessage({type:"hudby-preview-status",status:"error",error:message},"*");
}
</script>
</body>
</html>`;
}

export default function CodeRuntimePanel({ project, files = [], busy = false }) {
  const [status, setStatus] = useState("starting");
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const iframeRef = useRef(null);
  const setup = useMemo(() => buildPreviewSetup(project, files), [project, files]);
  const srcDoc = useMemo(() => createPreviewDocument(setup), [setup, refreshKey]);

  useEffect(() => {
    setStatus("starting");
    setError("");
    setLoaded(false);
  }, [srcDoc]);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (!data || data.type !== "hudby-preview-status") return;
      setStatus(data.status === "error" ? "error" : "running");
      setError(data.status === "error" ? String(data.error || "The preview failed to start.") : "");
      setLoaded(true);
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="hudby-border flex shrink-0 items-center gap-2 border-b px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {status === "error" ? <AlertCircle size={13} className="text-red-400" /> : status === "running" ? <Monitor size={13} className="text-emerald-400" /> : <Loader2 size={13} className="hudby-accent animate-spin" />}
          <span className="hudby-text truncate text-[12px] font-medium">
            {status === "error" ? "Preview error" : status === "running" ? "Browser preview running" : "Preparing browser preview"}
          </span>
          <span className="hudby-muted hidden text-[10px] sm:inline">{setup.sourceCount} workspace files · no Vercel runtime</span>
          {busy && <span className="hudby-accent text-[10px]">AI editing…</span>}
        </div>
        <button
          type="button"
          onClick={() => setRefreshKey((value) => value + 1)}
          title="Restart preview"
          className="hudby-muted rounded-lg p-1.5 hover:bg-white/[.06]"
        >
          <RefreshCw size={13} />
        </button>
        <a
          href="https://sandpack.codesandbox.io/docs"
          target="_blank"
          rel="noopener noreferrer"
          title="Browser preview engine documentation"
          className="hudby-muted rounded-lg p-1.5 hover:bg-white/[.06]"
        >
          <ExternalLink size={12} />
        </a>
      </div>
      {error && (
        <div role="alert" className="hudby-border flex shrink-0 items-start gap-2 border-b px-3 py-2 text-[11px] text-red-300">
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          <span className="min-w-0 whitespace-pre-wrap break-words">{error}</span>
        </div>
      )}
      <div className="relative min-h-0 flex-1 bg-white">
        {!loaded && status !== "error" && (
          <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-white text-sm text-slate-500">
            <Loader2 size={16} className="animate-spin" /> Compiling workspace preview…
          </div>
        )}
        <iframe
          key={refreshKey}
          ref={iframeRef}
          title="HUDBY local browser preview"
          srcDoc={srcDoc}
          sandbox="allow-scripts allow-forms allow-popups allow-modals"
          referrerPolicy="no-referrer"
          className="h-full w-full border-0 bg-white"
        />
      </div>
    </div>
  );
}
