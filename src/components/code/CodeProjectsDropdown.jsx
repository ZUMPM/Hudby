import { useState, useEffect, useRef, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, ChevronDown, Folder, Plus, Rocket, Loader2, AlertCircle, Github } from "lucide-react";

// Minimal top-bar dropdown for browsing, searching, and switching projects.
// Mirrors the Connectors dropdown pattern.
export default function CodeProjectsDropdown({ projects, activeProject, onSelect, onNew, loading, mode = "builder" }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const ref = useRef(null);

  useEffect(() => {
    const handler = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = (projects || []).slice();
    if (!q) return list;
    return list.filter((p) =>
      (p.title || "").toLowerCase().includes(q) ||
      (p.repo_name || "").toLowerCase().includes(q) ||
      (p.framework || "").toLowerCase().includes(q)
    );
  }, [projects, search]);

  const statusColor = (status) => {
    if (status === "deployed") return "rgb(var(--hudby-success-rgb))";
    if (status === "error") return "rgb(var(--hudby-danger-rgb))";
    return "rgb(var(--hudby-muted-rgb))";
  };

  const statusLabel = (status) => {
    if (mode === "code") return "Saved";
    if (status === "deployed") return "Live";
    if (status === "error") return "Error";
    if (status === "generating" || status === "deploying") return "Building";
    if (status === "planning" || status === "repo_created") return "Planning";
    return status || "Idle";
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen(!open)}
        className="hudby-surface-2 hudby-border flex min-h-9 items-center gap-2 rounded-xl border px-3 py-2 text-[12px] font-semibold hudby-text shadow-sm transition-all hover:border-[rgba(var(--hudby-accent-rgb),0.45)] hover:bg-[rgba(var(--hudby-accent-rgb),0.07)]"
      >
        <Folder size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        <span>Projects</span>
        {activeProject?.title && <span className="hudby-muted hidden max-w-[116px] truncate border-l border-white/10 pl-2 font-normal sm:inline">{activeProject.title}</span>}
        <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] tabular-nums hudby-muted">{(projects || []).length}</span>
        <ChevronDown size={12} className={`hudby-muted transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.15 }}
            className="hudby-surface hudby-border absolute left-0 top-full z-50 mt-2 w-[340px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border shadow-2xl"
            style={{ boxShadow: "0 12px 40px rgba(0,0,0,0.3)" }}
          >
            {/* Search */}
            <div className="hudby-border border-b p-2.5">
              <div className="relative">
                <Search size={14} className="hudby-muted absolute left-2.5 top-1/2 -translate-y-1/2" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search projects…"
                  autoFocus
                  className="hudby-surface-2 hudby-border hudby-text w-full rounded-lg border py-2 pl-8 pr-3 text-[12.5px] outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
                />
              </div>
            </div>

            {/* List */}
            <div className="hudby-scroll max-h-80 overflow-y-auto p-1.5">
              {loading ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 size={18} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                </div>
              ) : filtered.length === 0 ? (
                <p className="hudby-muted px-3 py-6 text-center text-[12px]">
                  {search ? `No projects match "${search}"` : "No projects yet"}
                </p>
              ) : (
                filtered.map((p) => {
                  const isActive = activeProject?.id === p.id;
                  return (
                    <button
                      key={p.id}
                      onClick={() => { onSelect(p); setOpen(false); }}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left transition-colors ${
                        isActive ? "bg-[rgba(var(--hudby-accent-rgb),0.1)]" : "hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
                      }`}
                    >
                      <div
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
                        style={{ background: "rgba(var(--hudby-accent-rgb),0.08)" }}
                      >
                        {p.repo_full_name ? <Github size={14} className="hudby-text" /> : p.status === "deployed" ? (
                          <Rocket size={13} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
                        ) : p.status === "error" ? (
                          <AlertCircle size={13} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
                        ) : (
                          <Folder size={13} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="hudby-text-bright truncate text-[12.5px] font-medium">{p.title || "Untitled"}</div>
                        <div className="hudby-muted truncate text-[10.5px]">
                          {p.repo_full_name ? p.repo_full_name : mode === "code" ? "Code project · not on GitHub" : `${p.framework || "Static"} · no repository`}
                        </div>
                      </div>
                      <span
                        className="shrink-0 text-[10px] font-semibold"
                        style={{ color: statusColor(p.status) }}
                      >
                        {statusLabel(p.status)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="hudby-border border-t p-2">
              <button
                onClick={() => { onNew(); setOpen(false); }}
                className="hudby-muted hover:hudby-text flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.06)]"
              >
                <Plus size={12} /> New project
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}