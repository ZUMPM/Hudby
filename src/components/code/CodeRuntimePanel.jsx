import { useEffect, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Loader2, Monitor, RefreshCw } from "lucide-react";
import { getLocalWorkspaceGenerationPause } from "@/lib/codeProjectWorkspace";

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
  let activeModuleUrl = null;
  let reactVendorUrl = null;
  let startupTimer = null;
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
  document.addEventListener("click", (event) => {
    const link = event.target?.closest?.("a[data-hudby-route]");
    if (!link) return;
    event.preventDefault();
    const path = link.getAttribute("data-hudby-route");
    if (path) parent.postMessage({ type: "hudby-browser-preview-navigate", path }, "*");
  });

  window.addEventListener("message", async (event) => {
    if (event.source !== parent || event.data?.type !== "hudby-browser-preview") return;
    const data = event.data;
    try {
      if (activeModuleUrl) URL.revokeObjectURL(activeModuleUrl);
      activeModuleUrl = null;

      const parsed = new DOMParser().parseFromString(String(data.html || ""), "text/html");
      const bootstrap = document.getElementById("hudby-preview-bootstrap");
      document.documentElement.lang = parsed.documentElement.lang || "en";
      document.title = parsed.title || "HUDBY Browser Preview";
      document.head.innerHTML = parsed.head.innerHTML;
      document.body.innerHTML = parsed.body.innerHTML;
      if (bootstrap) document.body.appendChild(bootstrap);

      globalThis.__HUDBY_ENV__ = data.env || {};
      if (data.reactVendor && !reactVendorUrl) {
        reactVendorUrl = URL.createObjectURL(new Blob([String(data.reactVendor)], {
          type: "text/javascript",
        }));
      }
      if (reactVendorUrl && data.importMap?.imports) {
        for (const specifier of Object.keys(data.importMap.imports)) {
          if (
            specifier === "react" ||
            specifier.startsWith("react/") ||
            specifier === "react-dom" ||
            specifier.startsWith("react-dom/")
          ) {
            data.importMap.imports[specifier] = reactVendorUrl;
          }
        }
      }
      if (data.importMap) {
        const map = document.createElement("script");
        map.type = "importmap";
        map.textContent = JSON.stringify(data.importMap);
        document.head.appendChild(map);
      }
      if (reactVendorUrl) {
        report("loading", "Loading HUDBY's local React runtime in the isolated preview.");
        globalThis.__HUDBY_REACT_VENDOR__ = await new Promise((resolve, reject) => {
          const timeout = window.setTimeout(() => reject(new Error("HUDBY's local React runtime did not initialize within 15 seconds.")), 15000);
          import(reactVendorUrl).then((module) => {
            window.clearTimeout(timeout);
            resolve(module);
          }).catch((error) => {
            window.clearTimeout(timeout);
            reject(error);
          });
        });
      }

      if (data.tailwind) {
        window.tailwind = {
          config: {
            darkMode: ["class"],
            theme: {
              extend: {
                colors: {
                  border: "hsl(var(--border))",
                  input: "hsl(var(--input))",
                  ring: "hsl(var(--ring))",
                  background: "hsl(var(--background))",
                  foreground: "hsl(var(--foreground))",
                  primary: { DEFAULT: "hsl(var(--primary))", foreground: "hsl(var(--primary-foreground))" },
                  secondary: { DEFAULT: "hsl(var(--secondary))", foreground: "hsl(var(--secondary-foreground))" },
                  destructive: { DEFAULT: "hsl(var(--destructive))", foreground: "hsl(var(--destructive-foreground))" },
                  muted: { DEFAULT: "hsl(var(--muted))", foreground: "hsl(var(--muted-foreground))" },
                  accent: { DEFAULT: "hsl(var(--accent))", foreground: "hsl(var(--accent-foreground))" },
                  popover: { DEFAULT: "hsl(var(--popover))", foreground: "hsl(var(--popover-foreground))" },
                  card: { DEFAULT: "hsl(var(--card))", foreground: "hsl(var(--card-foreground))" },
                  chart: {
                    1: "hsl(var(--chart-1))",
                    2: "hsl(var(--chart-2))",
                    3: "hsl(var(--chart-3))",
                    4: "hsl(var(--chart-4))",
                    5: "hsl(var(--chart-5))"
                  },
                  sidebar: {
                    DEFAULT: "hsl(var(--sidebar-background))",
                    foreground: "hsl(var(--sidebar-foreground))",
                    primary: "hsl(var(--sidebar-primary))",
                    "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
                    accent: "hsl(var(--sidebar-accent))",
                    "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
                    border: "hsl(var(--sidebar-border))",
                    ring: "hsl(var(--sidebar-ring))"
                  }
                },
                borderRadius: {
                  lg: "var(--radius)",
                  md: "calc(var(--radius) - 2px)",
                  sm: "calc(var(--radius) - 4px)"
                }
              }
            }
          }
        };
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
        await new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = item.src;
          script.type = item.type || "text/javascript";
          script.async = false;
          script.onload = resolve;
          script.onerror = () => reject(new Error("An external preview script could not be loaded: " + item.src));
          document.body.appendChild(script);
        });
      }

      document.getElementById("hudby-preview-loading")?.remove();
      if (data.js) {
        report("loading", "Loading app modules in the isolated preview.");
        activeModuleUrl = URL.createObjectURL(new Blob([String(data.js)], {
          type: "text/javascript",
        }));
        delete globalThis.__HUDBY_PREVIEW_MOUNT__;
        try {
          await Promise.race([
            (async () => {
              await import(activeModuleUrl);
              const mount = globalThis.__HUDBY_PREVIEW_MOUNT__;
              if (typeof mount !== "function") {
                throw new Error("The browser compiler did not provide a preview mount function.");
              }
              await mount();
            })(),
            new Promise((_, reject) => {
              startupTimer = window.setTimeout(() => reject(new Error(
                "Preview startup timed out. A third-party package CDN may be slow or blocked; refresh the preview or check the browser network."
              )), 30000);
            }),
          ]);
        } finally {
          if (startupTimer) window.clearTimeout(startupTimer);
          startupTimer = null;
          delete globalThis.__HUDBY_PREVIEW_MOUNT__;
          if (activeModuleUrl) URL.revokeObjectURL(activeModuleUrl);
          activeModuleUrl = null;
        }
      }
      report("running", "Browser app started successfully.");
    } catch (error) {
      if (startupTimer) window.clearTimeout(startupTimer);
      startupTimer = null;
      report("error", error?.message || error || "The preview failed to start.");
    }
  });
})();
</script>
</body>
</html>`;

export default function CodeRuntimePanel({ project, files = [], busy = false, onFixPreview = null, onSave }) {
  const iframeRef = useRef(null);
  const [iframeLoaded, setIframeLoaded] = useState(false);
  const [iframeLoadVersion, setIframeLoadVersion] = useState(0);
  const [refreshKey, setRefreshKey] = useState(0);
  const [buildState, setBuildState] = useState({ status: "idle", result: null, error: "" });
  const [runtimeError, setRuntimeError] = useState("");
  const [runtimeStatus, setRuntimeStatus] = useState("loading");
  const [previewPath, setPreviewPath] = useState("index.html");

  useEffect(() => {
    const htmlPages = (Array.isArray(files) ? files : [])
      .map((file) => String(file?.path || ""))
      .filter((path) => /\.html?$/i.test(path));
    if (htmlPages.length && !htmlPages.includes(previewPath)) {
      setPreviewPath(htmlPages.includes("index.html") ? "index.html" : htmlPages[0]);
    }
  }, [files, previewPath]);

  const generationPauseMessage = getLocalWorkspaceGenerationPause(project, busy);

  useEffect(() => {
    if (busy) {
      setBuildState((current) => current.status === "paused"
        ? { status: "building", result: null, error: "" }
        : current);
      return undefined;
    }
    if (generationPauseMessage) {
      setBuildState({ status: "paused", result: null, error: "" });
      setRuntimeError("");
      setRuntimeStatus("loading");
      return undefined;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      setBuildState({ status: "building", result: null, error: "" });
      setRuntimeError("");
      setRuntimeStatus("loading");
      import("@/lib/browserCodeRuntime")
        .then(({ buildBrowserPreview }) => buildBrowserPreview(project, files, previewPath))
        .then((result) => {
          if (!cancelled) setBuildState({ status: "ready", result, error: "" });
        })
        .catch((error) => {
          if (!cancelled) setBuildState({
            status: "error",
            result: null,
            error: String(error?.message || error || "The browser build failed.").slice(0, 5000),
          });
        });
    }, 350);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [busy, refreshKey, project, files, previewPath, generationPauseMessage]);

  useEffect(() => {
    const handleMessage = (event) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const data = event.data;
      if (!data) return;
      if (data.type === "hudby-browser-preview-navigate") {
        const path = String(data.path || "");
        if (!path || path.startsWith("/") || path.split("/").includes("..")) return;
        setRuntimeError("");
        setRuntimeStatus("loading");
        setPreviewPath(path);
        return;
      }
      if (data.type !== "hudby-browser-preview-status") return;
      if (data.status === "error") {
        setRuntimeError(String(data.detail || "A preview runtime error occurred."));
        setRuntimeStatus("error");
      } else if (data.status === "loading") {
        setRuntimeError("");
        setRuntimeStatus("loading");
      } else if (data.status === "running") {
        setRuntimeError("");
        setRuntimeStatus("running");
      }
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

  const status = buildState.status === "paused"
    ? "paused"
    : buildState.status === "error" || runtimeError || runtimeStatus === "error"
    ? "error"
    : buildState.status !== "ready"
      ? "building"
      : runtimeStatus === "running"
        ? "running"
        : "loading";

  const handleRefresh = async () => {
    if (typeof onSave === "function") {
      const saved = await onSave();
      if (saved === false) {
        setBuildState({
          status: "error",
          result: null,
          error: "The workspace could not be saved. Fix the save error before rebuilding the preview.",
        });
        return;
      }
    }
    setBuildState({ status: "building", result: null, error: "" });
    setRuntimeStatus("loading");
    setRuntimeError("");
    setIframeLoaded(false);
    setRefreshKey((value) => value + 1);
  };
  const error = buildState.error || runtimeError || generationPauseMessage;
  const previewPages = buildState.result?.pages || [];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="hudby-border flex shrink-0 items-center gap-2 border-b px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {status === "error" ? <AlertCircle size={13} className="text-red-400" /> : status === "running" ? <CheckCircle2 size={13} className="text-emerald-400" /> : <Loader2 size={13} className="hudby-accent animate-spin" />}
          <span className="hudby-text truncate text-[12px] font-medium">
            {status === "paused" ? "Build paused" : status === "error" ? "Preview error" : status === "running" ? "Browser preview running" : status === "loading" ? "Starting browser preview" : busy ? "AI editing workspace…" : "Building preview"}
          </span>
          <span className="hudby-muted hidden text-[10px] sm:inline">
            {status === "running" ? `Built in ${buildState.result?.buildMs ?? 0} ms · compiled in browser` : "Private workspace · no hosted sandbox"}
          </span>
        </div>
        {previewPages.length > 1 && (
          <select
            aria-label="Preview page"
            title="Switch preview page"
            value={previewPath}
            onChange={(event) => {
              setRuntimeError("");
              setRuntimeStatus("loading");
              setPreviewPath(event.target.value);
            }}
            className="hudby-surface-2 hudby-border hudby-text max-w-[150px] rounded-lg border px-2 py-1 text-[11px]"
          >
            {previewPages.map((path) => <option key={path} value={path}>{path}</option>)}
          </select>
        )}
        {busy && <span className="hudby-accent text-[10px]">AI editing…</span>}
        <button
          type="button"
          onClick={handleRefresh}
          disabled={busy || buildState.status === "building"}
          title="Rebuild preview"
          className="hudby-muted rounded-lg p-1.5 hover:bg-white/[.06]"
        >
          <RefreshCw size={13} />
        </button>
      </div>
      {error && (
        <div role="alert" className="hudby-border flex max-h-32 shrink-0 items-start gap-2 overflow-auto border-b px-3 py-2 text-[11px] text-red-300">
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          <pre className="min-w-0 flex-1 whitespace-pre-wrap break-words font-sans">{error}</pre>
          {onFixPreview && buildState.status !== "paused" && (
            <button
              type="button"
              disabled={busy}
              onClick={() => onFixPreview(error)}
              className="hudby-glass-btn shrink-0 rounded-lg px-2.5 py-1.5 text-[10.5px] font-medium disabled:opacity-50"
            >
              Fix with AI
            </button>
          )}
        </div>
      )}
      <div className="relative min-h-0 flex-1 bg-white">
        {(buildState.status === "building" || !iframeLoaded || status === "loading") && !error && (
          <div className="absolute inset-0 z-10 flex items-center justify-center gap-2 bg-white text-sm text-slate-500">
            <Loader2 size={16} className="animate-spin" /> {busy ? "Saving AI changes…" : buildState.status === "building" ? "Compiling project in your browser…" : "Starting the isolated preview…"}
          </div>
        )}
        {buildState.status === "paused" ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-500">
            <div className="max-w-md">
              <Monitor size={24} className="mx-auto mb-3 opacity-50" />
              <p className="font-medium text-slate-700">The app build has not finished yet.</p>
              <p className="mt-2">Your saved files are safe. Resolve the issue shown above, then select Continue in chat to finish the remaining files.</p>
            </div>
          </div>
        ) : buildState.status === "error" ? (
          <div className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-500">
            <div>
              <Monitor size={24} className="mx-auto mb-3 opacity-50" />
              <p>Fix the build error and the preview will restart automatically.</p>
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
