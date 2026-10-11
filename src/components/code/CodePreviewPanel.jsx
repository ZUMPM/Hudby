import { useState, useEffect, useRef } from "react";
import { motion } from "framer-motion";
import {
  ExternalLink, RefreshCw, Loader2, AlertCircle, Globe, Rocket, Code2,
  FileCode, Check, Github, Sparkles,
} from "lucide-react";
import CodeOnboarding from "./CodeOnboarding";
import HostingSwitcher from "./HostingSwitcher";

export default function CodePreviewPanel({ project, busy, deployStatus, previewUrl, onRefresh, connections, selectedHosting, onSelectHosting, onConnected }) {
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

  // No project — show onboarding or ready state
  if (!project || status === "idle") {
    return <CodeOnboarding connections={connections} onConnected={onConnected || onRefresh} selectedHosting={selectedHosting} onSelectHosting={onSelectHosting} />;
  }

  // Progress states
  if (status === "planning" || status === "repo_created" || status === "generating" || status === "deploying") {
    const steps = [
      { key: "planning", label: "Planning architecture", icon: Sparkles },
      { key: "repo_created", label: "Creating repository", icon: Github },
      { key: "generating", label: "Generating files", icon: FileCode },
      { key: "deploying", label: "Deploying to hosting", icon: Rocket },
    ];
    const currentIdx = steps.findIndex(s => s.key === status);

    return (
      <div className="flex h-full flex-col items-center justify-center px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm"
        >
          {/* Animated build visual */}
          <div className="mb-8 flex flex-col items-center">
            <div className="relative">
              <motion.div
                animate={{ rotate: 360 }}
                transition={{ duration: 3, repeat: Infinity, ease: "linear" }}
                className="flex h-16 w-16 items-center justify-center rounded-2xl"
                style={{
                  background: "linear-gradient(135deg, rgba(139,92,246,0.15), rgba(109,40,217,0.08))",
                }}
              >
                <Loader2 size={28} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </motion.div>
              <motion.div
                animate={{ scale: [1, 1.4, 1], opacity: [0.4, 0, 0.4] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="absolute inset-0 rounded-2xl"
                style={{ border: "2px solid rgba(139,92,246,0.3)" }}
              />
            </div>
            <h2 className="hudby-text-bright mt-5 text-[18px] font-semibold tracking-tight">Building your app</h2>
            <p className="hudby-muted mt-1 text-[13px]">{steps[currentIdx]?.label || "Working..."}...</p>
          </div>

          {/* Step tracker */}
          <div className="space-y-1">
            {steps.map((s, i) => {
              const Icon = s.icon;
              const done = i < currentIdx;
              const active = i === currentIdx;
              return (
                <motion.div
                  key={s.key}
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: i * 0.05 }}
                  className="flex items-center gap-3 rounded-xl px-2 py-2"
                  style={{
                    background: active ? "rgba(var(--hudby-accent-rgb),0.06)" : "transparent",
                  }}
                >
                  <div
                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-all"
                    style={
                      done
                        ? { background: "rgba(var(--hudby-success-rgb),0.12)" }
                        : active
                        ? { background: "rgba(var(--hudby-accent-rgb),0.12)" }
                        : { background: "rgba(var(--hudby-border-rgb),0.2)" }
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
                  <span className={`text-[13px] transition-colors ${done ? "hudby-text" : active ? "hudby-text-bright font-medium" : "hudby-muted"}`}>
                    {s.label}
                  </span>
                  {done && (
                    <span className="ml-auto text-[11px] font-medium" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                      Done
                    </span>
                  )}
                </motion.div>
              );
            })}
          </div>
          {project?.repo_full_name && (
            <div className="mt-6 flex justify-center">
              <HostingSwitcher project={project} connections={connections} onSwitched={onRefresh} />
            </div>
          )}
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
          <h2 className="hudby-text-bright text-[18px] font-semibold tracking-tight">Deployment failed</h2>
          <p className="hudby-muted mt-2 text-[13.5px] leading-relaxed">
            {project?.error_message || "Something went wrong during the build or deployment. Check the chat panel for details."}
          </p>
          {project?.repo_url && (
            <a href={project.repo_url} target="_blank" rel="noopener noreferrer"
              className="hudby-surface-2 hudby-border mt-5 inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-[13px] font-medium hudby-text transition-colors hover:opacity-80">
              <Github size={14} /> View repository
            </a>
          )}
          {project?.repo_full_name && (
            <div className="mt-4">
              <HostingSwitcher project={project} connections={connections} onSwitched={onRefresh} />
            </div>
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
          <motion.span
            animate={{ opacity: [1, 0.5, 1] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="h-2 w-2 rounded-full"
            style={{ background: "rgb(var(--hudby-success-rgb))" }}
          />
          <span className="text-[12px] font-medium" style={{ color: "rgb(var(--hudby-success-rgb))" }}>Live</span>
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
          <HostingSwitcher project={project} connections={connections} onSwitched={onRefresh} />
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