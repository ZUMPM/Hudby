import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Trash2, ChevronDown, Link as LinkIcon, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Shared management UI for link projects — used in the composer popup and Settings.
// Each project groups URLs; enabled links are surfaced to the AI as reference context.
// Styled to match the connector page card aesthetic.
export default function LinkProjectsManager({ onEnabledUrlsChange }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [newProject, setNewProject] = useState("");
  const [newUrl, setNewUrl] = useState({});
  const [saving, setSaving] = useState(false);
  const cbRef = useRef(onEnabledUrlsChange);

  useEffect(() => { cbRef.current = onEnabledUrlsChange; });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const page = await base44.entities.LinkProject.filter({}, { sort: "-created_date", limit: 100 });
      setProjects(page.items || []);
    } catch { setProjects([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const urls = [];
    projects.forEach((p) => (p.links || []).forEach((l) => { if (l.enabled && l.url) urls.push(l.url); }));
    cbRef.current?.(urls);
  }, [projects]);

  const addProject = async () => {
    const name = newProject.trim();
    if (!name || saving) return;
    setSaving(true);
    try {
      const created = await base44.entities.LinkProject.create({ name, links: [] });
      setProjects((prev) => [created, ...prev]);
      setNewProject("");
      setExpanded(created.id);
    } finally { setSaving(false); }
  };

  const addLink = async (projectId) => {
    const url = (newUrl[projectId] || "").trim();
    if (!url || saving) return;
    const proj = projects.find((p) => p.id === projectId);
    if (!proj) return;
    const normalized = /^https?:\/\//i.test(url) ? url : `https://${url}`;
    const links = [...(proj.links || []), { url: normalized, enabled: true }];
    setSaving(true);
    try {
      const updated = await base44.entities.LinkProject.update(projectId, { links });
      setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
      setNewUrl((prev) => ({ ...prev, [projectId]: "" }));
    } finally { setSaving(false); }
  };

  const toggleLink = async (projectId, idx) => {
    const proj = projects.find((p) => p.id === projectId);
    if (!proj) return;
    const links = (proj.links || []).map((l, i) => (i === idx ? { ...l, enabled: !l.enabled } : l));
    const updated = await base44.entities.LinkProject.update(projectId, { links });
    setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
  };

  const deleteLink = async (projectId, idx) => {
    const proj = projects.find((p) => p.id === projectId);
    if (!proj) return;
    const links = (proj.links || []).filter((_, i) => i !== idx);
    const updated = await base44.entities.LinkProject.update(projectId, { links });
    setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p)));
  };

  const deleteProject = async (projectId) => {
    await base44.entities.LinkProject.delete(projectId);
    setProjects((prev) => prev.filter((p) => p.id !== projectId));
  };

  return (
    <div className="w-full">
      {/* Add project — connector-style input */}
      <div className="flex gap-2 pb-3">
        <input
          value={newProject}
          onChange={(e) => setNewProject(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addProject()}
          placeholder="New link project…"
          className="hudby-border hudby-surface-2 hudby-text w-full rounded-lg border py-2 pl-3 pr-3 text-[13px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
        />
        <button
          onClick={addProject}
          disabled={!newProject.trim() || saving}
          className="hudby-glass-btn flex h-9 w-9 shrink-0 items-center justify-center rounded-lg disabled:opacity-30"
        >
          <Plus size={16} />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 size={16} className="animate-spin hudby-muted" />
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="hudby-muted mb-2 flex h-10 w-10 items-center justify-center rounded-full hudby-surface-3">
            <LinkIcon size={18} />
          </div>
          <p className="hudby-text text-[13px] font-medium">No link projects yet</p>
          <p className="hudby-muted mt-0.5 text-[12px]">Create one to group reference URLs for your AI.</p>
        </div>
      ) : (
        <div className="hudby-scroll max-h-[280px] overflow-y-auto pr-1">
          {projects.map((p) => {
            const isOpen = expanded === p.id;
            const enabledCount = (p.links || []).filter((l) => l.enabled).length;
            return (
              <div
                key={p.id}
                className="mb-2 rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))] transition-colors hover:border-[rgb(var(--hudby-border-rgb))]"
              >
                <div className="flex items-center gap-2 px-3 py-2.5">
                  <button
                    onClick={() => setExpanded(isOpen ? null : p.id)}
                    className="flex flex-1 items-center gap-2 text-left"
                  >
                    <motion.span animate={{ rotate: isOpen ? 90 : 0 }} className="hudby-muted">
                      <ChevronDown size={14} />
                    </motion.span>
                    <span className="hudby-text-bright truncate text-[13px] font-medium">{p.name}</span>
                    <span className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-bright-rgb))" }}>
                      {enabledCount}/{(p.links || []).length}
                    </span>
                  </button>
                  <button
                    onClick={() => deleteProject(p.id)}
                    className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-danger-rgb),0.1)]"
                    title="Delete project"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="hudby-border border-t px-3 py-2.5">
                        {(p.links || []).map((l, idx) => (
                          <div key={idx} className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 hover:bg-[rgba(var(--hudby-accent-rgb),0.04)]">
                            <LinkIcon size={12} className="shrink-0 hudby-muted" />
                            <span className={`flex-1 truncate text-[12px] ${l.enabled ? "hudby-text" : "hudby-muted"}`} title={l.url}>
                              {l.url}
                            </span>
                            <button
                              onClick={() => toggleLink(p.id, idx)}
                              className="relative h-4 w-7 shrink-0 rounded-full transition-colors"
                              style={{ background: l.enabled ? "rgb(var(--hudby-accent-rgb))" : "rgb(var(--hudby-surface-3-rgb))" }}
                              title={l.enabled ? "On" : "Off"}
                            >
                              <span
                                className="absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all"
                                style={{ left: l.enabled ? "14px" : "2px" }}
                              />
                            </button>
                            <button
                              onClick={() => deleteLink(p.id, idx)}
                              className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-danger-rgb),0.1)]"
                              title="Delete link"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        ))}
                        {(p.links || []).length === 0 && (
                          <p className="hudby-muted px-1.5 py-1.5 text-[11.5px]">No links yet.</p>
                        )}
                        <div className="mt-2 flex gap-2">
                          <input
                            value={newUrl[p.id] || ""}
                            onChange={(e) => setNewUrl((prev) => ({ ...prev, [p.id]: e.target.value }))}
                            onKeyDown={(e) => e.key === "Enter" && addLink(p.id)}
                            placeholder="Add a URL…"
                            className="hudby-border hudby-surface-2 hudby-text w-full flex-1 rounded-lg border px-2.5 py-1.5 text-[12px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
                          />
                          <button
                            onClick={() => addLink(p.id)}
                            disabled={!((newUrl[p.id] || "").trim()) || saving}
                            className="hudby-glass-btn flex h-8 w-8 shrink-0 items-center justify-center rounded-lg disabled:opacity-30"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}