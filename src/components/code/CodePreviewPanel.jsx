import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ExternalLink, RefreshCw, Loader2, AlertCircle, Globe, Rocket, Code2,
  FileCode, Check, Github, Cloud, Sparkles,
} from "lucide-react";

export default function CodePreviewPanel({ project, busy, deployStatus, previewUrl, onRefresh }) {
  const [iframeKey, setIframeKey] = useState(0);
  const [iframeError, setIframeError] = useState(false);
  const [loading, setLoading] = useState(false);
  const iframeRef = useRef(null);

  const url = previewUrl || project?.deployment_url;
  const status = project?.status || "idle";

  useEffect(() => {
    if (url) {
      setIframeError(false);
      setLoading(true);
      const timer = setTimeout(() => setLoading(false), 8000);
      return () => clearTimeout(timer);
    }
  }, [url, iframeKey]);

  const refresh = () => {
    setIframeKey(k => k + 1);
    setLoading(true);
    if (onRefresh) onRefresh();
  };

  // Empty state — no project yet
  if (!project || status === "idle") {
    return (
      <div className="flex h-full flex-col items-center justify-center px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="max-w-md text-center"
        >
          <div className="hudby-surface-2 hudby-border mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl border">
            <Code2 size={36} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
          </div>
          <h2 className="hudby-text-bright text-[22px] font-semibold tracking-tight">Your app will appear here</h2>
          <p className="hudby-muted mt-3 text-[14px] leading-relaxed">
            Describe what you want to build in the chat panel. Echo AI will create a GitHub repository,
            generate your application, and deploy it to your connected hosting provider.
          </p>
          <div className="hudby-border mt-6 flex items-center justify-center gap-6 border-t pt-6">
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Github size={14} /> GitHub repo
            </div>
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Cloud size={14} /> Auto-deploy
            </div>
            <div className="flex items-center gap-2 text-[12px] hudby-muted">
              <Globe size={14} /> Live URL
            </div>
          </div>
        </motion.div>
      </div>
    );
  }

  // Progress states
  if (status === "planning" || status === "repo_created" || status === "generating" || status === "deploying") {
    const steps = [
      { key: "planning", label: "Planning", icon: Sparkles },
      { key: "repo_created", label: "Repository", icon: Github },
      { key: "generating", label: "Generating files", icon: FileCode },
      { key: "deploying", label: "Deploying", icon: Rocket },
    ];
    const currentIdx = steps.findIndex(s => s.key === status);

    return (
      <div className="flex h-full flex-col items-center justify-center px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm"
        >
          <div className="mb-8 flex flex-col items-center">
            <Loader2 size={40} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            <h2 className="hudby-text-bright mt-5 text-[18px] font-semibold">Building your app</h2>
            <p className="hudby-muted mt-1 text-[13px]">{steps[currentIdx]?.label || "Working..."}...</p>
          </div>
          <div className="space-y-2">
            {steps.map((s, i) => {
              const Icon = s.icon;
              const done = i < currentIdx;
              const active = i === currentIdx;
              return (
                <div key={s.key} className="flex items-center gap-3">
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-lg ${done ? "hudby-surface-2" : active ? "hudby-surface-2" : "hudby-surface"}`}
                    style={done
                      ? { background: "rgba(var(--hudby-success-rgb),0.1)" }
                      : active
                      ? { background: "rgba(var(--hudby-accent-rgb),0.1)" }
                      : undefined
                    }
                  >
                    {done ? (
                      <Check size={15} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
                    ) : active ? (
                      <Loader2 size={15} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                    ) : (
                      <Icon size={15} className="hudby-muted" />
                    )}
                  </div>
                  <span className={`text-[13px] ${done ? "hudby-text" : active ? "hudby-text-bright font-medium" : "hudby-muted"}`}>
                    {s.label}
                  </span>
                </div>
              );
            })}
          </div>
        </motion.div>
      </div>
    );
  }

  // Error state
  if (status === "error" || deployStatus === "failed") {
    return (
      <div className="flex h-full flex-col items-center justify-center px-8">
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="max-w-md text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl"
            style={{ background: "rgba(var(--hudby-danger-rgb),0.1)" }}>
            <AlertCircle size={30} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
          </div>
          <h2 className="hudby-text-bright text-[18px] font-semibold">Deployment failed</h2>
          <p className="hudby-muted mt-2 text-[13.5px] leading-relaxed">
            {project?.error_message || "Something went wrong during the build or deployment. Check the chat panel for details."}
          </p>
          {project?.repo_url && (
            <a href={project.repo_url} target="_blank" rel="noopener noreferrer"
              className="hudby-surface-2 hudby-border mt-5 inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-[13px] font-medium hudby-text transition-colors hover:opacity-80">
              <Github size={14} /> View repository
            </a>
          )}
        </motion.div>
      </div>
    );
  }

  // Deployed — show live preview
  return (
    <div className="flex h-full flex-col">
      {/* Top bar */}
      <div className="hudby-border flex items-center gap-3 border-b px-4 py-2.5">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))" }} />
          <span className="hudby-muted text-[12px] font-medium">Live</span>
        </div>
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="hudby-text-bright hover:hudby-accent truncate text-[13px] font-medium transition-colors"
            style={{ maxWidth: "300px" }}
          >
            {url.replace(/^https?:\/\//, "")}
          </a>
        )}
        <div className="ml-auto flex items-center gap-1.5">
          <button
            onClick={refresh}
            className="hudby-muted hover:hudby-text flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
            title="Refresh preview"
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          </button>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="hudby-muted hover:hudby-text flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
              title="Open in new tab"
            >
              <ExternalLink size={13} />
            </a>
          )}
        </div>
      </div>

      {/* Preview area */}
      <div className="relative flex-1 overflow-hidden bg-white">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/80 backdrop-blur-sm">
            <Loader2 size={28} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
          </div>
        )}
        {iframeError ? (
          <div className="flex h-full flex-col items-center justify-center px-8">
            <div className="max-w-md text-center">
              <Globe size={36} className="hudby-muted mx-auto mb-4" />
              <h3 className="hudby-text-bright text-[16px] font-semibold">Can't display preview inline</h3>
              <p className="hudby-muted mt-2 text-[13px] leading-relaxed">
                This site's security settings prevent it from being embedded. Open it in a new tab instead.
              </p>
              {url && (
                <a href={url} target="_blank" rel="noopener noreferrer"
                  className="mt-5 inline-flex items-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-semibold text-white"
                  style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
                  <ExternalLink size={14} /> Open site
                </a>
              )}
            </div>
          </div>
        ) : url ? (
          <iframe
            ref={iframeRef}
            key={iframeKey}
            src={url}
            className="h-full w-full border-0"
            onLoad={() => setLoading(false)}
            onError={() => setIframeError(true)}
            sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
            referrerPolicy="no-referrer"
          />
        ) : (
          <div className="flex h-full items-center justify-center">
            <p className="hudby-muted text-[14px]">Waiting for deployment URL...</p>
          </div>
        )}
      </div>
    </div>
  );
}