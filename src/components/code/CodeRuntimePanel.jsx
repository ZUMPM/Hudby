import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle, CheckCircle2, ExternalLink, Loader2, Play, RefreshCw,
  Square, Terminal, Eye,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

const STATUS_LABELS = {
  stopped: "Not running",
  provisioning: "Preparing sandbox",
  installing: "Installing dependencies",
  running: "Running",
  error: "Runtime error",
};

function getWorkspaceSignature(files) {
  return JSON.stringify((Array.isArray(files) ? files : [])
    .map((file) => [String(file?.path || ""), String(file?.content ?? "")])
    .sort(([left], [right]) => left.localeCompare(right)));
}

export default function CodeRuntimePanel({ project, files = [], busy = false, onSave, onWorkspaceReload }) {
  const [status, setStatus] = useState("stopped");
  const [installStatus, setInstallStatus] = useState(null);
  const [previewUrl, setPreviewUrl] = useState(null);
  const [lastError, setLastError] = useState("");
  const [logs, setLogs] = useState({ install: "", dev: "" });
  const [terminalOutput, setTerminalOutput] = useState("");
  const [command, setCommand] = useState("");
  const [activeTab, setActiveTab] = useState("preview");
  const [action, setAction] = useState("");
  const [statusLoading, setStatusLoading] = useState(true);
  const [pollCount, setPollCount] = useState(0);
  const [error, setError] = useState("");
  const workspaceSignature = useMemo(() => getWorkspaceSignature(files), [files]);
  const lastSyncedSignatureRef = useRef("");
  const lastAttemptedSignatureRef = useRef("");

  const request = useCallback(async (runtimeAction, extra = {}) => {
    const { data, error: sessionError } = await supabase.auth.getSession();
    if (sessionError) throw sessionError;
    const token = data?.session?.access_token;
    if (!token) throw new Error("Your session has expired. Sign in again to start the preview.");

    const response = await fetch("/api/code-runtime", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      cache: "no-store",
      body: JSON.stringify({ action: runtimeAction, projectId: project.id, ...extra }),
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || "The workspace runtime request failed.");
    return result;
  }, [project?.id]);

  const applyResult = useCallback((result) => {
    if (result.status) setStatus(result.status);
    if (Object.prototype.hasOwnProperty.call(result, "installStatus")) setInstallStatus(result.installStatus || null);
    if (Object.prototype.hasOwnProperty.call(result, "previewUrl")) setPreviewUrl(result.previewUrl || null);
    if (Object.prototype.hasOwnProperty.call(result, "lastError")) setLastError(result.lastError || "");
    else if (result.status === "running") setLastError("");
    if (result.logs) setLogs(result.logs);
    if (result.status) setPollCount((count) => count + 1);
  }, []);

  const refreshStatus = useCallback(async (quiet = false) => {
    if (!project?.id) return;
    if (!quiet) setStatusLoading(true);
    try {
      const result = await request("status");
      applyResult(result);
      setError("");
    } catch (requestError) {
      if (!quiet) setError(requestError?.message || "Unable to check the preview runtime.");
      else setPollCount((count) => Math.min(count + 1, 48));
    } finally {
      if (!quiet) setStatusLoading(false);
    }
  }, [applyResult, project?.id, request]);

  useEffect(() => {
    let cancelled = false;
    setStatus("stopped");
    setInstallStatus(null);
    setPreviewUrl(null);
    setLastError("");
    setLogs({ install: "", dev: "" });
    setTerminalOutput("");
    setError("");
    setPollCount(0);
    setStatusLoading(true);
    request("status")
      .then((result) => { if (!cancelled) applyResult(result); })
      .catch((requestError) => { if (!cancelled) setError(requestError?.message || "Unable to check the preview runtime."); })
      .finally(() => { if (!cancelled) setStatusLoading(false); });
    return () => { cancelled = true; };
  }, [project?.id, request, applyResult]);

  useEffect(() => {
    if (!["provisioning", "installing"].includes(status) || pollCount >= 48) return undefined;
    const delay = pollCount < 6 ? 3500 : 10000;
    const timer = setTimeout(() => { void refreshStatus(true); }, delay);
    return () => clearTimeout(timer);
  }, [pollCount, refreshStatus, status]);

  useEffect(() => {
    if (status !== "running" || busy || action || !files.length) return undefined;
    if (
      workspaceSignature === lastSyncedSignatureRef.current ||
      workspaceSignature === lastAttemptedSignatureRef.current
    ) return undefined;

    const targetSignature = workspaceSignature;
    const timer = setTimeout(async () => {
      lastAttemptedSignatureRef.current = targetSignature;
      setAction("sync");
      setError("");
      try {
        await onSave?.();
        const result = await request("sync");
        applyResult(result);
        lastSyncedSignatureRef.current = targetSignature;
      } catch (syncError) {
        setError(syncError?.message || "Unable to sync editor changes to the live preview.");
      } finally {
        setAction("");
      }
    }, 700);

    return () => clearTimeout(timer);
  }, [action, applyResult, busy, onSave, request, status, workspaceSignature]);

  useEffect(() => {
    if (status !== "running") return undefined;
    // Keep an actively viewed preview warm; Vercel sandbox leases are finite.
    const timer = setTimeout(() => { void refreshStatus(true); }, 4 * 60 * 1000);
    return () => clearTimeout(timer);
  }, [pollCount, refreshStatus, status]);

  const startRuntime = async () => {
    if (!project?.id || !files.length || action || busy) return;
    setAction("start");
    setError("");
    setLastError("");
    setPollCount(0);
    setActiveTab("preview");
    try {
      if (status === "error") {
        const stopped = await request("stop");
        applyResult(stopped);
      }
      await onSave?.();
      const result = await request("start");
      applyResult(result);
      lastSyncedSignatureRef.current = workspaceSignature;
      lastAttemptedSignatureRef.current = workspaceSignature;
    } catch (requestError) {
      setError(requestError?.message || "Unable to start the preview runtime.");
      setStatus("error");
    } finally {
      setAction("");
    }
  };

  const stopRuntime = async () => {
    if (!project?.id || action) return;
    setAction("stop");
    setError("");
    try {
      const result = await request("stop");
      applyResult(result);
    } catch (requestError) {
      setError(requestError?.message || "Unable to stop the preview runtime.");
    } finally {
      setAction("");
    }
  };

  const runCommand = async (event) => {
    event.preventDefault();
    const nextCommand = command.trim();
    if (!nextCommand || action || status !== "running") return;
    setAction("command");
    setError("");
    setActiveTab("terminal");
    try {
      await onSave?.();
      const result = await request("command", { command: nextCommand });
      const syncWarning = result.sync?.skippedFiles
        ? "Workspace sync warning: " + result.sync.skippedFiles + " file(s) could not be read or exceeded the file limit; " + (result.sync.preservedFiles || 0) + " previously saved version(s) were retained."
        : "";
      const output = [result.stdout, result.stderr && "STDERR:\n" + result.stderr, syncWarning]
        .filter(Boolean).join("\n");
      setTerminalOutput((current) => [current, "$ " + nextCommand, output || "(no output)", "Exit code: " + result.exitCode].filter(Boolean).join("\n\n").slice(-16000));
      applyResult(result);
      setCommand("");
      if (result.sync?.savedFiles !== undefined) {
        const refreshedFiles = await onWorkspaceReload?.();
        if (Array.isArray(refreshedFiles)) {
          const refreshedSignature = getWorkspaceSignature(refreshedFiles);
          lastSyncedSignatureRef.current = refreshedSignature;
          lastAttemptedSignatureRef.current = refreshedSignature;
          if (!refreshedFiles.length) {
            const stopped = await request("stop");
            applyResult(stopped);
          }
        }
      }
    } catch (requestError) {
      setError(requestError?.message || "The terminal command failed.");
    } finally {
      setAction("");
    }
  };

  const loadLogs = async () => {
    if (action) return;
    setAction("logs");
    setError("");
    try {
      const result = await request("logs");
      applyResult(result);
      setTerminalOutput((current) => [
        current,
        "=== Dependency installation ===",
        result.logs?.install || "(no install output)",
        "=== Development server ===",
        result.logs?.dev || "(no server output)",
      ].filter(Boolean).join("\n\n").slice(-16000));
      setActiveTab("terminal");
    } catch (requestError) {
      setError(requestError?.message || "Unable to load runtime logs.");
    } finally {
      setAction("");
    }
  };

  const working = Boolean(action);
  const starting = status === "provisioning" || status === "installing";
  const statusColor = status === "running" ? "rgb(var(--hudby-success-rgb))"
    : status === "error" ? "rgb(var(--hudby-danger-rgb))"
      : "var(--hudby-text-secondary,#a1a1aa)";

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="hudby-border flex flex-wrap items-center gap-2 border-b px-3 py-2">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          {status === "running" ? <CheckCircle2 size={14} style={{ color: statusColor }} /> : status === "error" ? <AlertCircle size={14} style={{ color: statusColor }} /> : <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: statusColor }} />}
          <span className="truncate text-[12px] font-medium" style={{ color: statusColor }}>{action === "sync" ? "Syncing editor changes" : (STATUS_LABELS[status] || "Runtime status")}</span>
          {installStatus === "ready" && status === "running" && <span className="hudby-muted text-[10px]">Dependencies ready</span>}
        </div>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setActiveTab("preview")} className={"rounded-lg px-2.5 py-1.5 text-[11px] font-medium " + (activeTab === "preview" ? "bg-white/[.08] text-white" : "hudby-muted hover:hudby-text")}>
            <Eye size={12} className="mr-1 inline" /> Preview
          </button>
          <button type="button" onClick={() => setActiveTab("terminal")} className={"rounded-lg px-2.5 py-1.5 text-[11px] font-medium " + (activeTab === "terminal" ? "bg-white/[.08] text-white" : "hudby-muted hover:hudby-text")}>
            <Terminal size={12} className="mr-1 inline" /> Terminal
          </button>
          <button type="button" onClick={() => void refreshStatus()} disabled={statusLoading || working} title="Refresh runtime status" className="hudby-muted rounded-lg p-1.5 hover:bg-white/[.06] disabled:opacity-40">
            {statusLoading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />}
          </button>
          {status === "running" || starting ? (
            <button type="button" onClick={stopRuntime} disabled={working} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium hudby-text hover:bg-white/[.06] disabled:opacity-40">
              {working ? <Loader2 size={12} className="animate-spin" /> : <Square size={11} />} Stop
            </button>
          ) : status === "error" ? (
            <>
              <button type="button" onClick={stopRuntime} disabled={working} className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-[11px] font-medium hudby-text hover:bg-white/[.06] disabled:opacity-40">
                {working && action === "stop" ? <Loader2 size={12} className="animate-spin" /> : <Square size={11} />} Stop
              </button>
              <button type="button" onClick={startRuntime} disabled={working || busy || !files.length} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40" style={{ background: "rgb(var(--hudby-accent-rgb))" }}>
                {working ? <Loader2 size={12} className="animate-spin" /> : <Play size={11} />} Restart
              </button>
            </>
          ) : (
            <button type="button" onClick={startRuntime} disabled={working || busy || !files.length || starting} className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white disabled:cursor-not-allowed disabled:opacity-40" style={{ background: "rgb(var(--hudby-accent-rgb))" }}>
              {working || starting ? <Loader2 size={12} className="animate-spin" /> : <Play size={11} />} {starting ? "Starting…" : "Run preview"}
            </button>
          )}
        </div>
      </div>

      {error && <div role="alert" className="hudby-border border-b px-3 py-2 text-[11px] leading-relaxed" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{error}</div>}
      {lastError && status === "error" && <div className="hudby-border border-b px-3 py-2 text-[11px] leading-relaxed" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{lastError}</div>}

      <div className="min-h-0 flex-1 overflow-hidden">
        {activeTab === "preview" ? (
          previewUrl && status === "running" ? (
            <div className="flex h-full min-h-0 flex-col bg-white">
              <div className="flex items-center justify-between gap-2 border-b border-black/10 bg-white px-3 py-1.5">
                <span className="truncate text-[10px] text-zinc-500">{previewUrl.replace(/^https?:\/\//, "")}</span>
                <a href={previewUrl} target="_blank" rel="noopener noreferrer" className="text-zinc-500 hover:text-zinc-900" title="Open preview in a new tab"><ExternalLink size={12} /></a>
              </div>
              <iframe title="Live project preview" src={previewUrl} className="min-h-0 flex-1 border-0 bg-white" sandbox="allow-scripts allow-same-origin allow-forms allow-popups" referrerPolicy="no-referrer" />
            </div>
          ) : (
            <div className="flex h-full flex-col items-center justify-center px-6 text-center">
              <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl" style={{ background: "rgba(var(--hudby-accent-rgb),.1)", color: "rgb(var(--hudby-accent-rgb))" }}>
                {starting ? <Loader2 size={20} className="animate-spin" /> : <Play size={18} />}
              </div>
              <h3 className="hudby-text-bright text-[14px] font-semibold">{starting ? "Preparing your workspace" : status === "error" ? "Preview needs attention" : "Run your project"}</h3>
              <p className="hudby-muted mt-1.5 max-w-sm text-[11.5px] leading-relaxed">
                {starting ? "HUDBY is restoring your isolated workspace and starting its development server." : status === "error" ? "Check the runtime logs or restart the preview after fixing the issue." : files.length ? "Start an isolated development environment. Your source files stay saved to your HUDBY project." : "Generate or add project files before starting a live preview."}
              </p>
              {status === "error" && <button type="button" onClick={loadLogs} disabled={working} className="hudby-muted mt-3 text-[11px] underline underline-offset-2 hover:hudby-text">View runtime logs</button>}
            </div>
          )
        ) : (
          <div className="flex h-full min-h-0 flex-col bg-[#090b10]">
            <div className="hudby-border flex items-center justify-between border-b px-3 py-2">
              <span className="hudby-muted text-[10px] font-semibold uppercase tracking-wider">Project terminal</span>
              <button type="button" onClick={loadLogs} disabled={working} className="hudby-muted inline-flex items-center gap-1 text-[10px] hover:hudby-text disabled:opacity-40">
                {working && action === "logs" ? <Loader2 size={11} className="animate-spin" /> : <RefreshCw size={11} />} Load logs
              </button>
            </div>
            <pre aria-live="polite" className="hudby-scroll min-h-0 flex-1 overflow-auto whitespace-pre-wrap break-words px-3 py-3 font-mono text-[11px] leading-relaxed text-zinc-300">{terminalOutput || logs.dev || "The terminal is ready when the runtime is running. Commands execute inside your isolated project sandbox."}</pre>
            <form onSubmit={runCommand} className="flex items-center gap-2 border-t border-white/10 px-3 py-2.5">
              <span className="font-mono text-[12px] text-emerald-400">$</span>
              <input value={command} onChange={(event) => setCommand(event.target.value)} disabled={status !== "running" || working} maxLength={2000} placeholder={status === "running" ? "npm test" : "Start the runtime to use the terminal"} className="min-w-0 flex-1 bg-transparent font-mono text-[11px] text-white outline-none placeholder:text-zinc-600 disabled:opacity-50" />
              <button type="submit" disabled={!command.trim() || status !== "running" || working} className="rounded-md px-2.5 py-1.5 text-[10px] font-semibold text-white disabled:opacity-35" style={{ background: "rgb(var(--hudby-accent-rgb))" }}>
                {working && action === "command" ? <Loader2 size={12} className="animate-spin" /> : "Run"}
              </button>
            </form>
          </div>
        )}
      </div>
      <div className="hudby-border border-t px-3 py-1.5">
        <p className="hudby-muted text-[9.5px] leading-relaxed">Isolated preview runtime · source files sync to your HUDBY project · Run preview to resume after a session pause</p>
      </div>
    </div>
  );
}
