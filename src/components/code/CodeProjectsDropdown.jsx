import { useState, useEffect, useRef, useMemo, useId } from "react";
import { getProjectMode, getProjectStatus } from "@/lib/codeProjectWorkspace";
import { motion, AnimatePresence } from "framer-motion";
import { Search, ChevronDown, Folder, Plus, Rocket, Loader2, AlertCircle, Github, MoreHorizontal, Pencil, Trash2, Check, X } from "lucide-react";

// Shared project switcher for the separate App Builder and Code workspaces.
export default function CodeProjectsDropdown({ projects, activeProject, onSelect, onNew, onNewLocal, loading, mode = "builder", onRename, onDelete }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [menuId, setMenuId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [editTitle, setEditTitle] = useState("");
  const [deleteConfirmId, setDeleteConfirmId] = useState(null);
  const [workingId, setWorkingId] = useState(null);
  const [actionError, setActionError] = useState("");
  const ref = useRef(null);
  const buttonRef = useRef(null);
  const editRef = useRef(null);
  const panelId = useId();

  useEffect(() => {
    const pointerHandler = (event) => {
      if (ref.current && !ref.current.contains(event.target)) {
        setOpen(false);
        setMenuId(null);
        setDeleteConfirmId(null);
      }
    };
    const keyHandler = (event) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        setMenuId(null);
        setDeleteConfirmId(null);
        buttonRef.current?.focus();
      }
    };
    document.addEventListener("pointerdown", pointerHandler);
    document.addEventListener("keydown", keyHandler);
    return () => {
      document.removeEventListener("pointerdown", pointerHandler);
      document.removeEventListener("keydown", keyHandler);
    };
  }, [open]);

  useEffect(() => {
    if (editingId) editRef.current?.focus();
  }, [editingId]);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    const list = (projects || []).slice();
    if (!q) return list;
    return list.filter((p) =>
      (p.title || "").toLowerCase().includes(q) ||
      (p.repo_name || "").toLowerCase().includes(q) ||
      (p.repo_full_name || "").toLowerCase().includes(q) ||
      (p.framework || "").toLowerCase().includes(q)
    );
  }, [projects, search]);

  const statusColor = (tone) => {
    if (tone === "success") return "rgb(var(--hudby-success-rgb))";
    if (tone === "danger") return "rgb(var(--hudby-danger-rgb))";
    if (tone === "accent") return "rgb(var(--hudby-accent-rgb))";
    return "rgb(var(--hudby-muted-rgb))";
  };

  const projectModeFor = (project) => mode === "all" ? getProjectMode(project) : mode;

  const formatUpdatedAt = (value) => {
    const timestamp = Date.parse(value || "");
    if (!timestamp) return "Recently updated";
    const minutes = Math.max(0, Math.floor((Date.now() - timestamp) / 60000));
    if (minutes < 1) return "Just updated";
    if (minutes < 60) return `${minutes}m ago`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `${hours}h ago`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d ago`;
    return new Date(timestamp).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  const beginRename = (project) => {
    setEditingId(project.id);
    setEditTitle(project.title || "");
    setMenuId(null);
    setDeleteConfirmId(null);
    setActionError("");
  };

  const saveRename = async (project) => {
    const title = editTitle.trim();
    if (!title || title === (project.title || "")) {
      setEditingId(null);
      return;
    }
    setWorkingId(project.id);
    setActionError("");
    try {
      await onRename?.(project, title, projectModeFor(project));
      setEditingId(null);
    } catch (error) {
      setActionError(error?.message || "Could not rename this project.");
    } finally {
      setWorkingId(null);
    }
  };

  const confirmDelete = async (project) => {
    setWorkingId(project.id);
    setActionError("");
    try {
      await onDelete?.(project, projectModeFor(project));
      setDeleteConfirmId(null);
      setMenuId(null);
    } catch (error) {
      setActionError(error?.message || "Could not delete this project.");
    } finally {
      setWorkingId(null);
    }
  };

  return (
    <div className="relative" ref={ref}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-expanded={open}
        aria-controls={panelId}
        className="hudby-surface-2 hudby-border flex min-h-9 items-center gap-2 rounded-xl border px-3 py-2 text-[12px] font-semibold hudby-text shadow-sm transition-colors"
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
            id={panelId}
            className="hudby-overlay-surface hudby-surface hudby-border absolute left-0 top-full z-50 mt-2 w-[360px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border shadow-2xl"
            style={{ boxShadow: "0 12px 40px rgba(0,0,0,0.3)" }}
          >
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

            <div className="hudby-scroll max-h-80 overflow-y-auto p-1.5">
              {loading ? (
                <div className="flex items-center justify-center py-6">
                  <Loader2 size={18} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                </div>
              ) : filtered.length === 0 ? (
                <p className="hudby-muted px-3 py-6 text-center text-[12px]">{search ? `No projects match "${search}"` : "No projects yet"}</p>
              ) : (
                filtered.map((p) => {
                  const isActive = activeProject?.id === p.id;
                  const isEditing = editingId === p.id;
                  const isDeleting = deleteConfirmId === p.id;
                  const isWorking = workingId === p.id;
                  const projectStatus = getProjectStatus(p);
                  return (
                    <div key={p.id} className="relative mb-1">
                      <div className={`group flex items-center gap-2 rounded-lg border px-2 py-2 text-left transition-all duration-150 ${isActive ? "border-[rgba(var(--hudby-accent-rgb),0.32)] bg-[rgba(var(--hudby-accent-rgb),0.13)] shadow-[inset_0_0_0_1px_rgba(var(--hudby-accent-rgb),0.08)]" : "border-transparent bg-transparent hover:bg-[rgba(var(--hudby-accent-rgb),0.07)]"}`}>
                        <button type="button" onClick={() => { if (!isEditing && !isDeleting) { onSelect(p); setOpen(false); } }} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md text-left outline-none focus-visible:ring-2 focus-visible:ring-[rgba(var(--hudby-accent-rgb),0.5)]">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
                            {projectStatus.label === "Live" ? (
                              <Rocket size={14} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
                            ) : projectStatus.tone === "danger" ? (
                              <AlertCircle size={14} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
                            ) : p.repo_full_name ? (
                              <Github size={15} className="hudby-text" />
                            ) : (
                              <Folder size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            {isEditing ? (
                              <input ref={editRef} value={editTitle} onChange={(e) => setEditTitle(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveRename(p); } if (e.key === "Escape") setEditingId(null); }} onClick={(e) => e.stopPropagation()} className="hudby-surface hudby-border hudby-text w-full rounded-md border px-2 py-1 text-[12px] outline-none focus:border-[rgb(var(--hudby-accent-rgb))]" aria-label="Project name" />
                            ) : (
                              <>
                                <div className="hudby-text-bright truncate text-[12.5px] font-medium">{p.title || "Untitled"}</div>
                                <div className="hudby-muted truncate text-[10.5px]">{p.repo_full_name || (p.deployment_url ? (p.deployment_url.split("://").slice(1).join("://") || p.deployment_url) : p.hosting_provider && p.hosting_provider !== "local" ? `${p.hosting_provider} hosting` : `${p.framework || "Local"} workspace`)}</div>
                                <div className="hudby-muted truncate text-[9.5px]">{formatUpdatedAt(p.updated_date || p.created_date)}</div>
                              </>
                            )}
                          </div>
                        </button>
                        {isEditing ? (
                          <div className="flex shrink-0 items-center gap-1">
                            <button type="button" onClick={() => saveRename(p)} disabled={!editTitle.trim() || isWorking} title="Save name" className="flex h-7 w-7 items-center justify-center rounded-md text-emerald-400 hover:bg-emerald-400/10 disabled:opacity-40">{isWorking ? <Loader2 size={13} className="animate-spin" /> : <Check size={14} />}</button>
                            <button type="button" onClick={() => setEditingId(null)} title="Cancel rename" className="hudby-muted flex h-7 w-7 items-center justify-center rounded-md hover:bg-white/[0.07]"><X size={13} /></button>
                          </div>
                        ) : (
                          <>
                            <span className="shrink-0 text-[10px] font-semibold" style={{ color: statusColor(projectStatus.tone) }}>{projectStatus.label}</span>
                            <button type="button" onClick={(e) => { e.stopPropagation(); setMenuId(menuId === p.id ? null : p.id); setDeleteConfirmId(null); setActionError(""); }} aria-label={`Manage ${p.title || "project"}`} title="Project options" className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-all hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgba(var(--hudby-accent-rgb),0.5)] ${menuId === p.id ? "bg-white/[0.12] opacity-100" : "opacity-55 group-hover:opacity-100"}`}><MoreHorizontal size={15} /></button>
                          </>
                        )}
                      </div>
                      <AnimatePresence>
                        {menuId === p.id && !isEditing && (
                          <motion.div initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} className="hudby-overlay-surface absolute right-2 top-10 z-20 w-36 rounded-lg border p-1 shadow-xl hudby-border hudby-surface">
                            <button type="button" onClick={() => beginRename(p)} className="hudby-text flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[11px] transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.12)]"><Pencil size={12} /> Rename</button>
                            <button type="button" onClick={() => { setDeleteConfirmId(p.id); setMenuId(null); }} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-[11px] text-red-400 transition-colors hover:bg-red-400/10"><Trash2 size={12} /> Delete</button>
                          </motion.div>
                        )}
                      </AnimatePresence>
                      {isDeleting && (
                        <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-red-400/20 bg-red-400/[0.06] px-2.5 py-2">
                          <span className="min-w-0 truncate text-[10.5px] text-red-300">Delete this project?</span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button type="button" onClick={() => setDeleteConfirmId(null)} className="hudby-muted rounded-md px-2 py-1 text-[10px] hover:bg-white/[0.07]">Cancel</button>
                            <button type="button" onClick={() => confirmDelete(p)} disabled={isWorking} className="inline-flex items-center gap-1 rounded-md bg-red-500/15 px-2 py-1 text-[10px] font-semibold text-red-300 hover:bg-red-500/25 disabled:opacity-50">{isWorking ? <Loader2 size={11} className="animate-spin" /> : <Trash2 size={11} />} Delete</button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
            {actionError && <div className="border-t px-3 py-2 text-[10.5px] text-red-400 hudby-border">{actionError}</div>}
            <div className="hudby-border border-t p-2">
              {onNewLocal && (
                <button type="button" onClick={() => { void onNewLocal(); setOpen(false); }} className="hudby-text flex w-full items-center justify-center gap-1.5 rounded-lg py-2 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.1)]">
                  <Plus size={12} /> New local workspace
                </button>
              )}
              <button type="button" onClick={() => { onNew(); setOpen(false); }} className="hudby-muted hover:hudby-text flex w-full items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.1)]">
                <Plus size={12} /> New project
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}