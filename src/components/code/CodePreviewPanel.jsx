import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ExternalLink, RefreshCw, AlertCircle, Globe, Rocket, Code2,
  FileCode, Check, Github, Sparkles, Loader2, Terminal, Wand2,
} from "lucide-react";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import CodeOnboarding from "./CodeOnboarding";
import DomainButton from "./CodeIntegrationsBar";
import { codeBuilder } from "@/lib/codePipeline";
import { useT } from "@/lib/i18n";
import CodeRepoWorkspacePanel from "./CodeRepoWorkspacePanel";
import CodePlayground from "./CodePlayground";
import CodeRuntimePanel from "./CodeRuntimePanel";

export default function CodePreviewPanel({ project, busy, deployStatus, previewUrl, onRefresh, connections, selectedHosting, onSelectHosting, onConnected, onRevert, onContinueWithLogs, codeProjects = [], codeProjectsLoading = false, onSelectCodeProject, maxFiles = 0, frozenPaths = [], onMaxFilesChange, onToggleFreeze, onToggleFreezeAll, onOnlyThisFile, localFiles = [], localActiveFile, setLocalActiveFile, localCodeView, setLocalCodeView, localLanguage = "auto", onLocalEditFile, onLocalCreateFile, onLocalSave, onLocalRuntimeSave, onLocalWorkspaceReload }) {
  const [iframeKey, setIframeKey] = useState(0);
  const [iframeError, setIframeError] = useState(false);
  const [loading, setLoading] = useState(false);
  const iframeRef = useRef(null);
  const t = useT();

  const url = previewUrl || project?.deployment_url;
  const status = project?.status || "idle";
  const showingPreviousDeployment = Boolean(url) && (status === "error" || deployStatus === "failed");
  const creditBlocked = /need credits|insufficient credits|add credits/i.test(String(project?.error_message || ""));
  const [workspaceTab, setWorkspaceTab] = useState("preview");
  const [pendingCommit, setPendingCommit] = useState("");
  const [editorDeployState, setEditorDeployState] = useState(null);
  const onRefreshRef = useRef(onRefresh);

  useEffect(() => { onRefreshRef.current = onRefresh; }, [onRefresh]);

  useEffect(() => {
    setWorkspaceTab("preview");
    setPendingCommit("");
    setEditorDeployState(null);
  }, [project?.id]);

  useEffect(() => {
    if (!pendingCommit || !project?.id) return undefined;
    let cancelled = false;
    const watchDeployment = async () => {
      for (let attempt = 0; attempt < 45; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 4000));
        if (cancelled) return;
        try {
          const result = await codeBuilder("deploy_status", { project_id: project.id, commit_sha: pendingCommit });
          if (result?.status === "published") {
            setEditorDeployState({ status: "published" });
            setPendingCommit("");
            setIframeKey((current) => current + 1);
            await onRefreshRef.current?.();
            return;
          }
          if (result?.status === "failed") {
            setEditorDeployState({ status: "failed", error: result.error || "The hosting build failed." });
            setPendingCommit("");
            await onRefreshRef.current?.();
            return;
          }
        } catch (error) {
          if (attempt === 44) setEditorDeployState({ status: "waiting", error: error.message });
        }
      }
      if (!cancelled) {
        setEditorDeployState({ status: "waiting" });
        setPendingCommit("");
        await onRefreshRef.current?.();
      }
    };
    watchDeployment();
    return () => { cancelled = true; };
  }, [pendingCommit, project?.id]);

  const handleSaveCommitted = (result) => {
    if (result?.deploy_started && result?.commit_sha) {
      setEditorDeployState({ status: "building" });
      setPendingCommit(result.commit_sha);
    } else {
      setEditorDeployState({ status: "published" });
    }
    onRefreshRef.current?.();
  };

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

  // Repo-less Builder projects run in HUDBY's isolated workspace; GitHub and hosting stay optional.
  if (project && (
    !project.repo_full_name ||
    project.hosting_provider === "local" ||
    project.source_settings?.__execution_mode === "local"
  )) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="hudby-border flex items-center justify-between gap-3 border-b px-4 py-2">
          <WorkspaceTabs activeTab={workspaceTab} onChange={setWorkspaceTab} project={project} localWorkspace />
          <div className="flex min-w-0 items-center gap-2">
            <span className="hudby-muted truncate text-[11px]">Private HUDBY workspace · {localFiles.length} {localFiles.length === 1 ? "file" : "files"}</span>
            {busy && <span className="hudby-accent shrink-0 text-[10px]">Building…</span>}
          </div>
        </div>
        <div className="relative min-h-0 flex-1">
          <div className={workspaceTab === "preview" ? "h-full w-full" : "hidden h-full w-full"}>
            <CodeRuntimePanel
              key={project.id}
              project={project}
              files={localFiles}
              busy={busy}
              onFixPreview={onContinueWithLogs}
              onSave={onLocalRuntimeSave || onLocalSave}
              onWorkspaceReload={onLocalWorkspaceReload}
            />
          </div>
          <div className={workspaceTab === "files" ? "h-full w-full" : "hidden h-full w-full"}>
            <CodePlayground
              files={localFiles}
              view={localCodeView}
              setView={setLocalCodeView}
              activeFile={localActiveFile}
              setActiveFile={setLocalActiveFile}
              onEditFile={onLocalEditFile}
              onCreateFile={onLocalCreateFile}
              language={localLanguage}
              readOnly={busy}
              onSave={onLocalSave}
              maxFiles={maxFiles}
              frozenPaths={frozenPaths}
              onMaxFilesChange={onMaxFilesChange}
              onToggleFreeze={onToggleFreeze}
              onToggleFreezeAll={onToggleFreezeAll}
              onOnlyThisFile={onOnlyThisFile}
            />
          </div>
        </div>
      </div>
    );
  }

  // No project — show local-first onboarding. Existing repository projects keep their hosting setup flow.
  // No project — show onboarding or ready state
  if (!project || status === "idle") {
    return <CodeOnboarding connections={connections} onConnected={onConnected || onRefresh} selectedHosting={selectedHosting} onSelectHosting={onSelectHosting} project={project} codeProjects={codeProjects} codeProjectsLoading={codeProjectsLoading} onSelectCodeProject={onSelectCodeProject} />;
  }

  // Repository workspace — available after the GitHub repository exists, including during recovery.
  if (workspaceTab === "files" && project?.repo_full_name) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        <div className="hudby-border flex items-center justify-between gap-3 border-b px-4 py-2">
          <WorkspaceTabs activeTab="files" onChange={setWorkspaceTab} project={project} />
          <div className="flex min-w-0 items-center gap-2">
            <span className="hudby-muted truncate text-[11px]">{project.repo_full_name} · {project.branch || "main"}</span>
            {project.repo_url && <a href={project.repo_url} target="_blank" rel="noopener noreferrer" title="Open GitHub repository" className="hudby-muted hover:hudby-text"><Github size={14} /></a>}
          </div>
        </div>
        <div className="min-h-0 flex-1">
          <CodeRepoWorkspacePanel
              freezeControls
              project={project}
              busy={busy}
              deployState={editorDeployState}
              onSaveCommitted={handleSaveCommitted}
              onContinueWithLogs={onContinueWithLogs}
              maxFiles={maxFiles}
              frozenPaths={frozenPaths}
              onMaxFilesChange={onMaxFilesChange}
              onToggleFreeze={onToggleFreeze}
              onToggleFreezeAll={onToggleFreezeAll}
              onOnlyThisFile={onOnlyThisFile}
          />
        </div>
      </div>
    );
  }

  // Progress states
  if (status === "planning" || status === "repo_created" || status === "generating" || status === "deploying") {
    const steps = [
      { key: "planning", label: t("code.planningArch"), icon: Sparkles },
      { key: "repo_created", label: t("code.creatingRepo"), icon: Github },
      { key: "generating", label: t("code.generatingFiles"), icon: FileCode },
      { key: "deploying", label: t("code.deployingHosting"), icon: Rocket },
    ];
    const currentIdx = steps.findIndex(s => s.key === status);

    return (
      <div className="flex h-full flex-col">
        {project?.repo_full_name && <div className="hudby-border border-b px-4 py-2"><WorkspaceTabs activeTab="preview" onChange={setWorkspaceTab} project={project} /></div>}
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-8">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="w-full max-w-sm"
        >
          {/* Animated build visual */}
          <div className="mb-8 flex flex-col items-center">
            <div className="relative">
              <motion.div
                animate={{ scale: [1, 1.06, 1] }}
                transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
                className="flex h-16 w-16 items-center justify-center rounded-2xl"
                style={{
                  background: "linear-gradient(135deg, rgba(139,92,246,0.15), rgba(109,40,217,0.08))",
                }}
              >
                <HudbyLogo size={36} glow={false} />
              </motion.div>
              <motion.div
                animate={{ scale: [1, 1.4, 1], opacity: [0.4, 0, 0.4] }}
                transition={{ duration: 2, repeat: Infinity }}
                className="absolute inset-0 rounded-2xl"
                style={{ border: "2px solid rgba(139,92,246,0.3)" }}
              />
            </div>
            <h2 className="hudby-text-bright mt-5 text-[18px] font-semibold tracking-tight">{t("code.buildingApp")}</h2>
            <p className="hudby-muted mt-1 text-[13px]">{steps[currentIdx]?.label || t("code.working")}...</p>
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
                      <HudbyLogo size={15} glow={false} />
                    ) : (
                      <Icon size={15} className="hudby-muted" />
                    )}
                  </div>
                  <span className={`text-[13px] transition-colors ${done ? "hudby-text" : active ? "hudby-text-bright font-medium" : "hudby-muted"}`}>
                    {s.label}
                  </span>
                  {done && (
                    <span className="ml-auto text-[11px] font-medium" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                      {t("code.done")}
                    </span>
                  )}
                </motion.div>
              );
            })}
          </div>
        </motion.div>
        </div>
      </div>
    );
  }

  // Error state — shows the failure, lets the user view build logs, and continue with AI fix
  if ((status === "error" || deployStatus === "failed") && !url) {
    return (
      <div className="flex h-full min-h-0 flex-col">
        {project?.repo_full_name && <div className="hudby-border border-b px-4 py-2"><WorkspaceTabs activeTab="preview" onChange={setWorkspaceTab} project={project} /></div>}
        <div className="min-h-0 flex-1">
          <DeployErrorView
            project={project}
            onContinueWithLogs={onContinueWithLogs}
            onOpenFiles={() => setWorkspaceTab("files")}
            busy={busy}
            t={t}
          />
        </div>
      </div>
    );
  }

  // Deployed — show live preview
  return (
    <div className="flex h-full flex-col">
      {/* Top bar */}
      <div className="hudby-border flex items-center gap-3 border-b px-4 py-2.5">
        <WorkspaceTabs activeTab="preview" onChange={setWorkspaceTab} project={project} />
        <div className="flex items-center gap-2">
          <motion.span
            animate={{ opacity: [1, 0.5, 1] }}
            transition={{ duration: 2, repeat: Infinity }}
            className="h-2 w-2 rounded-full"
            style={{ background: showingPreviousDeployment ? "rgb(var(--hudby-warning-rgb))" : "rgb(var(--hudby-success-rgb))" }}
          />
          <span className="text-[12px] font-medium" style={{ color: showingPreviousDeployment ? "rgb(var(--hudby-warning-rgb))" : "rgb(var(--hudby-success-rgb))" }}>{showingPreviousDeployment ? (deployStatus === "failed" ? "Previous version live" : "Live · update paused") : t("code.live")}</span>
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
          <DomainButton project={project} />
          <button
            onClick={refresh}
            className="hudby-muted hover:hudby-text flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
            title={t("code.refreshPreview")}
          >
            <RefreshCw size={13} className={loading ? "animate-spin" : ""} />
          </button>
          {url && (
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="hudby-muted hover:hudby-text flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
              title={t("code.openNewTab")}
            >
              <ExternalLink size={13} />
            </a>
          )}
        </div>
      </div>

      {showingPreviousDeployment && (
        <div className="hudby-border flex items-center justify-between gap-3 border-b px-4 py-2.5" style={{ background: "rgba(var(--hudby-warning-rgb),0.06)" }}>
          <div className="min-w-0">
            <p className="hudby-text text-[12px] font-medium">
              {deployStatus === "failed" ? "Latest update failed — showing your previous live version." : "Your existing live site is preserved."}
            </p>
            <p className="hudby-muted mt-0.5 truncate text-[11px]">
              {creditBlocked ? "Add Hudby Credits to continue building." : project?.error_message || "The latest update did not complete."}
            </p>
          </div>
          {deployStatus === "failed" && !creditBlocked && onContinueWithLogs && (
            <button
              onClick={() => onContinueWithLogs()}
              disabled={busy}
              className="hudby-glass-btn inline-flex shrink-0 items-center gap-1.5 px-3 py-1.5 text-[12px] disabled:opacity-50"
            >
              <Wand2 size={13} /> Continue & Fix
            </button>
          )}
        </div>
      )}

      {/* Preview area */}
      <div className="relative flex-1 overflow-hidden bg-white">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/80 backdrop-blur-sm">
            <HudbyLogo size={32} glow />
          </div>
        )}
        {iframeError ? (
          <div className="flex h-full flex-col items-center justify-center px-8">
            <div className="max-w-md text-center">
              <Globe size={36} className="hudby-muted mx-auto mb-4" />
              <h3 className="hudby-text-bright text-[16px] font-semibold">{t("code.cantDisplay")}</h3>
              <p className="hudby-muted mt-2 text-[13px] leading-relaxed">
                {t("code.cantDisplayDesc")}
              </p>
              {url && (
                <a href={url} target="_blank" rel="noopener noreferrer" className="hudby-glass-btn group mt-5 px-4 py-2.5 text-[13px]">
                  <ExternalLink size={14} /> {t("code.openSite")}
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
            <p className="hudby-muted text-[14px]">{t("code.waitingUrl")}</p>
          </div>
        )}
      </div>
    </div>
  );
}

// Error state with deploy logs viewer and AI-assisted continue.
function WorkspaceTabs({ activeTab, onChange, project, localWorkspace = false }) {
  if (!project?.repo_full_name && !localWorkspace) return null;
  const base = "inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11px] font-medium transition-colors";
  const active = "bg-[rgba(var(--hudby-accent-rgb),0.14)] text-[rgb(var(--hudby-accent-rgb))]";
  const inactive = "hudby-muted hover:hudby-text hover:bg-white/[0.05]";
  return (
    <div className="flex shrink-0 items-center gap-1 rounded-xl p-0.5" style={{ background: "rgba(var(--hudby-border-rgb),0.18)" }}>
      <button type="button" onClick={() => onChange("preview")} className={base + " " + (activeTab === "preview" ? active : inactive)}>
        <Globe size={12} /> Preview
      </button>
      <button type="button" onClick={() => onChange("files")} className={base + " " + (activeTab === "files" ? active : inactive)}>
        <Code2 size={12} /> Files
      </button>
    </div>
  );
}

function DeployErrorView({ project, onContinueWithLogs, onOpenFiles, busy, t }) {
  const [showLogs, setShowLogs] = useState(false);
  const [logs, setLogs] = useState(null);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Auto-fetch logs on mount so the AI always has them when the user clicks Continue & Fix.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingLogs(true);
      try {
        const res = await codeBuilder("deploy_logs", { project_id: project.id });
        if (!cancelled) setLogs(res.logs || "");
      } catch (e) {
        if (!cancelled) setLogs("");
      } finally {
        if (!cancelled) setLoadingLogs(false);
      }
    })();
    return () => { cancelled = true; };
  }, [project.id]);

  const toggleLogs = () => {
    if (logs === null) return;
    setShowLogs((v) => !v);
  };

  const handleContinue = () => {
    onContinueWithLogs?.(logs);
  };

  return (
    <div className="flex h-full flex-col items-center justify-center px-8">
      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="w-full max-w-md">
        <div className="text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl" style={{ background: "rgba(var(--hudby-danger-rgb),0.1)" }}>
            <AlertCircle size={30} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
          </div>
          <h2 className="hudby-text-bright text-[18px] font-semibold tracking-tight">{t("code.deploymentFailed")}</h2>
          <p className="hudby-muted mt-2 text-[13.5px] leading-relaxed">
            {project?.error_message || t("code.deploymentError")}
          </p>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {project?.repo_url && (
            <a href={project.repo_url} target="_blank" rel="noopener noreferrer"
              className="hudby-surface-2 hudby-border inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-[13px] font-medium hudby-text transition-colors hover:opacity-80">
              <Github size={14} /> {t("code.viewRepo")}
            </a>
          )}
          {onOpenFiles && (
            <button type="button" onClick={onOpenFiles} className="hudby-glass-btn inline-flex items-center gap-2 px-4 py-2 text-[13px]">
              <Code2 size={14} /> Open files
            </button>
          )}
          <button
            onClick={toggleLogs}
            disabled={loadingLogs || logs === null}
            className="hudby-surface-2 hudby-border inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-[13px] font-medium hudby-text transition-colors hover:opacity-80 disabled:opacity-50"
          >
            {loadingLogs ? <Loader2 size={14} className="animate-spin" /> : <Terminal size={14} />}
            {showLogs ? "Hide logs" : "View build logs"}
          </button>
          {onContinueWithLogs && (
            <button
              onClick={handleContinue}
              disabled={busy || loadingLogs}
              className="hudby-glass-btn inline-flex items-center gap-2 px-4 py-2 text-[13px] disabled:opacity-50"
            >
              <Wand2 size={14} /> Continue & Fix
            </button>
          )}
        </div>

        <AnimatePresence>
          {showLogs && logs !== null && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              className="mt-4 overflow-hidden"
            >
              <div className="hudby-scroll hudby-surface-2 hudby-border max-h-64 overflow-y-auto rounded-xl border p-3">
                <pre className="hudby-mono hudby-text whitespace-pre-wrap break-words text-[11px] leading-relaxed">{logs || "No logs available."}</pre>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}