import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { GitBranch, ChevronDown, Loader2, RotateCcw, ExternalLink } from "lucide-react";
import { codeBuilder } from "@/lib/codePipeline";

function timeAgo(dateStr) {
  if (!dateStr) return "";
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(dateStr).toLocaleDateString();
}

// Compact commit-history dropdown for the builder toolbar.
// Shows recent commits with messages, dates, and a Restore action that reverts
// the repo to that commit (preserving history) and triggers a redeploy.
export default function CommitHistoryDropdown({ project, onRevert, busy }) {
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [commits, setCommits] = useState([]);
  const [currentSha, setCurrentSha] = useState(null);
  const [reverting, setReverting] = useState(null);
  const [error, setError] = useState(null);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const fetchCommits = async () => {
    if (!project?.repo_full_name) return;
    setLoading(true);
    setError(null);
    try {
      const res = await codeBuilder("list_commits", { project_id: project.id });
      setCommits(res.commits || []);
      setCurrentSha(res.current_sha || null);
    } catch (e) {
      setError(e.message || "Failed to load commits");
    } finally {
      setLoading(false);
    }
  };

  const handleOpen = () => {
    const next = !open;
    setOpen(next);
    if (next && commits.length === 0) fetchCommits();
  };

  const handleRevert = async (commit) => {
    if (reverting || busy) return;
    setReverting(commit.sha);
    setError(null);
    try {
      const restored = await codeBuilder("revert_commit", { project_id: project.id, commit_sha: commit.sha });
      setOpen(false);
      // Poll the new revert commit, not the historical commit selected by the user.
      onRevert?.(restored.commit_sha || commit.sha, commit.message);
    } catch (e) {
      setError(e.message || "Failed to restore");
    } finally {
      setReverting(null);
    }
  };

  if (!project?.repo_full_name) return null;

  return (
    <div ref={ref} className="relative">
      <button
        onClick={handleOpen}
        disabled={busy}
        className="hudby-surface-2 hudby-border flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium hudby-text transition-colors hover:opacity-80 disabled:opacity-50"
        title="Commit history"
      >
        <GitBranch size={13} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        <span className="hidden sm:inline">History</span>
        <ChevronDown size={12} className="hudby-muted" />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="hudby-overlay-surface hudby-surface hudby-border absolute right-0 top-full z-50 mt-1 w-80 rounded-xl border p-1.5 shadow-xl"
          >
            <div className="flex items-center justify-between px-2 py-1.5">
              <span className="hudby-muted text-[10px] font-semibold uppercase tracking-wider">Commit History</span>
              {project.repo_url && (
                <a
                  href={project.repo_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hudby-muted hover:hudby-text flex items-center gap-1 text-[10px] transition-colors"
                >
                  Repo <ExternalLink size={10} />
                </a>
              )}
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-6">
                <Loader2 size={18} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
            ) : error ? (
              <div className="px-2 py-3 text-center text-[11px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>
                {error}
              </div>
            ) : (
              <div className="hudby-scroll max-h-80 overflow-y-auto">
                {commits.map((c) => {
                  const isCurrent = c.sha === currentSha || c.sha.startsWith(String(currentSha || "").slice(0, 7));
                  return (
                    <div
                      key={c.sha}
                      className="group flex items-start gap-2 rounded-lg px-2 py-2 transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.04)]"
                    >
                      <div className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md" style={{ background: isCurrent ? "rgba(var(--hudby-success-rgb),0.1)" : "rgb(var(--hudby-surface-3-rgb))" }}>
                        {isCurrent ? (
                          <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))" }} />
                        ) : (
                          <GitBranch size={10} className="hudby-muted" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="hudby-text truncate text-[12px] font-medium leading-tight">{c.message}</p>
                        <p className="hudby-muted mt-0.5 text-[10px]">
                          {c.short_sha} · {timeAgo(c.date)}{c.author ? ` · ${c.author}` : ""}
                        </p>
                      </div>
                      {!isCurrent && (
                        <button
                          onClick={() => handleRevert(c)}
                          disabled={reverting === c.sha || busy}
                          className="hudby-muted hover:text-[rgb(var(--hudby-accent-rgb))] flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-medium opacity-0 transition-opacity hover:bg-[rgba(var(--hudby-accent-rgb),0.08)] group-hover:opacity-100 disabled:opacity-40"
                          title="Restore this version"
                        >
                          {reverting === c.sha ? (
                            <Loader2 size={11} className="animate-spin" />
                          ) : (
                            <RotateCcw size={11} />
                          )}
                          Restore
                        </button>
                      )}
                    </div>
                  );
                })}
                {commits.length === 0 && (
                  <div className="hudby-muted px-2 py-4 text-center text-[11px]">No commits yet</div>
                )}
              </div>
            )}
            {error && (
              <div className="mt-1 px-2 py-1.5 text-[11px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>
                {error}
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}