import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Monitor, RefreshCw } from "lucide-react";
import { buildBrowserPreview } from "@/lib/browserCodeRuntime";

const PREVIEW_DOCUMENT = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>HUDBY Browser Preview</title>
<style>
html,body{width:100%;height:100%;margin:0;background:#fff;color:#111827;font-family:Inter,ui-sans-serif,system-ui,sans-serif}
body{min-height:100%;overflow:auto}
#hudby-preview-loading{padding:20px;color:#6b7280;font-size:13px}
</style>
</head>
<body>
<div id="hudby-preview-loading">Waiting for the local browser build…</div>
<script id="hudby-preview-bootstrap">
(() => {
  let activeUrl = null;
  const report = (status, detail) => parent.postMessage({
    type: "hudby-browser-preview-status",
    status,
    detail: String(detail || "").slice(0, 3000)
  }, "*");
  const createMemoryStorage = () => {
    const values = new Map();
    return {
      get length() { return values.size; },
      key: (index) => [...values.keys()][index] ?? null,
      getItem: (key) => values.has(String(key)) ? values.get(String(key)) : null,
      setItem: (key, value) => values.set(String(key), String(value)),
      removeItem: (key) => values.delete(String(key)),
      clear: () => values.clear()
    };
  };
  try {
    Object.defineProperty(window, "localStorage", { configurable: true, value: createMemoryStorage() });
    Object.defineProperty(window, "sessionStorage", { configurable: true, value: createMemoryStorage() });
  } catch {}
  window.addEventListener("error", (event) => report("error", event.message || "A preview script failed."));
  window.addEventListener("unhandledrejection", (event) => report("error", event.reason?.message || event.reason || "An unhandled preview promise failed."));

  window.addEventListener("message", async (event) => {
    if (event.source !== parent || event.data?.type !== "hudby-browser-preview") return;
    const data = event.data;
    try {
      if (activeUrl) URL.revokeObjectURL(activeUrl);
      activeUrl = null;

      const parsed = new DOMParser().parseFromString(String(data.html || ""), "text/html");
      const bootstrap = document.getElementById("hudby-preview-bootstrap");
      document.documentElement.lang = parsed.documentElement.lang || "en";
      document.title = parsed.title || "HUDBY Browser Preview";
      document.head.innerHTML = parsed.head.innerHTML;
      document.body.innerHTML = parsed.body.innerHTML;
      if (bootstrap) document.body.appendChild(bootstrap);

      globalThis.__HUDBY_ENV__ = data.env || {};
      if (data.importMap) {
        const map = document.createElement("script");
        map.type = "importmap";
        map.textContent = JSON.stringify(data.importMap);
        document.head.appendChild(map);
      }

      if (data.tailwind) {
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = "https://cdn.tailwindcss.com";
          script.onload = resolve;
          script.onerror = () => reject(new Error("Tailwind preview styles could not be loaded."));
          document.head.appendChild(script);
        });
      }

      if (data.css) {
        const style = document.createElement("style");
        style.setAttribute("data-hudby-preview", "workspace");
        style.textContent = data.css;
        document.head.appendChild(style);
      }

      for (const item of data.externalScripts || []) {
        const script = document.createElement("script");
        script.src = item.src;
        script.type = item.type || "text/javascript";
        script.async = Boolean(item.async);
        script.defer = Boolean(item.defer);
        document.body.appendChild(script);
      }

      document.getElementById("hudby-preview-loading")?.remove();
      if (data.js) {
        const blob = new Blob([data.js], { type: "text/javascript" });
        activeUrl = URL.createObjectURL(blob);
        await import(activeUrl);
      }
      report("running", "Browser build completed.");
    } catch (error) {
      report("error", error?.message || error || "The preview failed to start.");
    }
  });
})();
</script>
</body>
</html>`;

function getWorkspaceSignature(project, files) {
  const values = [
    project?.id || "",
    project?.framework || "",
    JSON.stringify(project?.integration_config || {}),
    ...(Array.isArray(files) ? files.map((file) => String(file.path || "") + "\u0000" + String(file.content || "")) : []),
  ];
  let hash = 2166136261;
  const source = values.join("\u0001");
  for (let index = 0; index < source.length; index++) {
    hash ^= source.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

export default function CodeRuntimePanel({ project, files = [], busy = false, onFixPreview }) {
  const iframeRef = useRef(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [iframeLoadVersion, setIframeLoadVersion] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [buildState, setBuildState] = useState({ status: "idle", result: null, error: "" });
  const [runtimeError, setRuntimeError] = useState("");
  const signature = useMemo(() => getWorkspaceSignature(project, files), [project, files]);

  useEffect(() => {
    if (busy) return undefined;
    let cancelled = false;
    setBuildState({ status: "building", result: null, error: "" });
    setRuntimeError("");
    buildBrowserPreview(project, files).then((result) => {
      if (!cancelled) setBuildState({ status: "ready", result, error: "" });
    }).catch((error) => {
      if (!cancelled) setBuildState({
        status: "error",
        result: null,
        error: String(error?.message || error || "The browser build failed.").slice(0, 5000),
      });
    });
    return () => { cancelled = true; };
  }, [signature, busy, refreshKey, project, files]);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (!data || data.type !== "hudby-browser-preview-status") return;
      if (data.status === "error") setRuntimeError(String(data.detail || "A preview runtime error occurred."));
      else setRuntimeError("");
    };
    window.addEventListener("message", handleMessage);
    return () => window.removeEventListener("message", handleMessage);
  }, []);

  useEffect(() => {
    if (!iframeLoaded || buildState.status !== "ready" || !iframeRef.current?.contentWindow) return;
    setRuntimeError("");
    iframeRef.current.contentWindow.postMessage({
      type: "hudby-browser-preview",
      ...buildState.result,
    }, "*");
  }, [iframeLoaded, iframeLoadVersion, buildState]);

  const status = buildState.status === "error" || runtimeError
    ? "error"
    : buildState.status === "ready"
      ? "running"
      : "building";
  const error = buildState.error || runtimeError;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="hudby-border flex shrink-0 items-center gap-2 border-b px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {status === "error" ? <AlertCircle size={13} className="text-red-400" /> : status === "running" ? <CheckCircle2 size={13} className="text-emerald-400" /> : <Loader2 size={13} className="hudby-accent animate-spin" />}
          <span className="hudby-text truncate text-[12px] font-medium">
            {status === "error" ? "Preview error" : status === "running" ? "Browser preview running" : busy ? "AI editing workspace…" : "Building preview"}
          </span>
          <span className="hudby-muted hidden text-[10px] sm:inline">
            {status === "running" ? `Built in ${buildState.result?.buildMs ?? 0} ms · source stays in this browser` : "Private workspace · no hosted sandbox"}
          </span>
        </div>
        {busy && <span className="hudby-accent text-[10px]">AI editing…</span>}
        <button
          type="button"
          onClick={() => { setIframeLoaded(false); setRefreshKey((value) => value + 1); }}
          title="Rebuild preview"
          className="hudby-muted rounded-lg p-1.5 hover:bg-white/[.06]"
        >
          <RefreshCw size={13} />
        </button>
      </div>
      {error && (
        <div role="alert" className="hudby-border flex max-h-32 shrink-0 items-start gap-2 overflow-auto border-b px-3 py-2 text-[11px] text-red-300">
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          <pre className="min-w-0 whitespace-pre-wrap break-words font-sans">{error}</pre>
        </div>
      )}
      <div className="relative min-h-0 flex-1 bg-white">
        {(buildState.status === "building" || !iframeLoaded) && !error && (
          <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-white text-sm text-slate-500">
            <Loader2 size={16} className="animate-spin" /> {busy ? "Saving AI changes…" : "Compiling project in your browser…"}
          </div>
        )}
        {buildState.status === "error" ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-500">
            <div>
            <Monitor size={24} className="mx-auto mb-3 opacity-50" />
            <p>Fix the build error and the preview will restart automatically.</p>
            {onFixPreview && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onFixPreview(error)}
                className="hudby-glass-btn mt-4 inline-flex items-center gap-2 rounded-lg px-3 py-2 text-[12px] font-medium disabled:opacity-50"
              >
                Fix preview with AI
              </button>
            )}
          </div>
          </div>
        ) : (
          <iframe
            key={refreshKey}
            ref={iframeRef}
            title="HUDBY private browser preview"
            srcDoc={PREVIEW_DOCUMENT}
            onLoad={() => { setIframeLoaded(true); setIframeLoadVersion((value) => value + 1); }}
            sandbox="allow-scripts allow-forms allow-popups allow-modals"
            referrerPolicy="no-referrer"
            className="h-full w-full border-0 bg-white"
          />
        )}
      </div>
    </div>
  );
}
