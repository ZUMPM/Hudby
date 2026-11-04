import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Trash2, ChevronDown, Link as LinkIcon, Loader2, Search } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Shared management UI for link projects — used in the composer popup and Settings.
// Each project groups URLs; enabled links are surfaced to the AI as reference context.
export default function LinkProjectsManager({ onEnabledUrlsChange }) {
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [newProject, setNewProject] = useState("");
  const [newUrl, setNewUrl] = useState({});
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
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
    projects.forEach((p) => { if (p.enabled !== false) (p.links || []).forEach((l) => { if (l.enabled && l.url) urls.push(l.url); }); });
    cbRef.current?.(urls);
  }, [projects]);

  const addProject = async () => {
    const name = newProject.trim();
    if (!name || saving) return;
    setSaving(true);
    try {
      const created = await base44.entities.LinkProject.create({ name, enabled: true, links: [] });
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

  const toggleProject = async (projectId) => { const proj = projects.find((p) => p.id === projectId); if (!proj) return; const updated = await base44.entities.LinkProject.update(projectId, { enabled: proj.enabled === false }); setProjects((prev) => prev.map((p) => (p.id === projectId ? updated : p))); };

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
      <div className="mb-2 flex items-center gap-2 rounded-lg border px-2.5" style={{ borderColor: "rgb(var(--hudby-border-rgb) / 0.45)", background: "rgb(var(--hudby-surface-2-rgb))" }}><Search size={13} className="hudby-muted" /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search sources…" className="w-full bg-transparent py-2 text-[12px] outline-none hudby-text" /></div>
      {/* Add project input */}
      <div className="flex gap-2 pb-2.5">
        <input
          value={newProject}
          onChange={(e) => setNewProject(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addProject()}
          placeholder="New link collection…"
          className="w-full rounded-lg border px-3 py-2 text-[13px] outline-none transition-colors"
          style={{
            background: "rgb(var(--hudby-surface-2-rgb))",
            borderColor: "rgb(var(--hudby-border-rgb) / 0.5)",
            color: "rgb(var(--hudby-text-rgb))",
          }}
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
          <div
            className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-2xl"
            style={{ background: "rgba(139,92,246,0.08)" }}
          >
            <LinkIcon size={20} style={{ color: "rgb(var(--hudby-accent-bright-rgb))" }} />
          </div>
          <p className="hudby-text text-[13px] font-medium">No link sources yet</p>
          <p className="hudby-muted mt-1 max-w-[200px] text-[11.5px] leading-relaxed">
            Create a collection to group reference URLs for your AI.
          </p>
        </div>
      ) : (
        <div className="hudby-scroll max-h-[280px] overflow-y-auto pr-1">
          {projects.filter((p) => (p.name || "").toLowerCase().includes(search.toLowerCase()) || (p.links || []).some((l) => (l.url || "").toLowerCase().includes(search.toLowerCase()))).map((p) => {
            const isOpen = expanded === p.id;
            const enabledCount = p.enabled === false ? 0 : (p.links || []).filter((l) => l.enabled).length;
            return (
              <div
                key={p.id}
                className="mb-2 overflow-hidden rounded-xl border transition-colors"
                style={{
                  borderColor: isOpen
                    ? "rgba(139,92,246,0.22)"
                    : "rgb(var(--hudby-border-rgb) / 0.4)",
                  background: "rgb(var(--hudby-surface-rgb))",
                }}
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
                    <span
                      className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold"
                      style={{
                        background: enabledCount > 0
                          ? "rgba(139,92,246,0.12)"
                          : "rgba(var(--hudby-surface-3-rgb), 0.8)",
                        color: enabledCount > 0
                          ? "rgb(var(--hudby-accent-bright-rgb))"
                          : "rgb(var(--hudby-muted-rgb))",
                      }}
                    >
                      {enabledCount}/{(p.links || []).length}
                    </span>
                  </button>
                  <button
                    onClick={() => toggleProject(p.id)}
                    className="relative h-4 w-7 shrink-0 rounded-full transition-colors"
                    style={{ background: p.enabled === false ? "rgba(var(--hudby-surface-3-rgb), 0.8)" : "rgb(var(--hudby-accent-rgb))" }}
                    title={p.enabled === false ? "Enable collection" : "Disable collection"}
                    aria-label={p.enabled === false ? "Enable collection" : "Disable collection"}
                  >
                    <span className="absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all" style={{ left: p.enabled === false ? "2px" : "14px" }} />
                  </button>
                  <button onClick={() => deleteProject(p.id)} className="hudby-muted flex h-7 w-7 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-danger-rgb),0.1)] hover:text-[rgb(var(--hudby-danger-rgb))]" title="Delete project"><Trash2 size={13} /></button>
                </div>

                <AnimatePresence>
                  {isOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="border-t px-3 py-2.5" style={{ borderColor: "rgb(var(--hudby-border-rgb) / 0.3)" }}>
                        {(p.links || []).map((l, idx) => (
                          <div
                            key={idx}
                            className="flex items-center gap-2.5 rounded-lg px-1.5 py-1.5 transition-colors hover:bg-[rgba(139,92,246,0.04)]"
                          >
                            <LinkIcon size={12} className="shrink-0 hudby-muted" />
                            <span
                              className={`flex-1 truncate text-[12px] ${l.enabled && p.enabled !== false ? "hudby-text" : "hudby-muted"}`}
                              title={l.url}
                            >
                              {l.url}
                            </span>
                            <button
                              onClick={() => toggleLink(p.id, idx)}
                              className="relative h-4 w-7 shrink-0 rounded-full transition-colors"
                              style={{
                                background: l.enabled && p.enabled !== false
                                  ? "rgb(var(--hudby-accent-rgb))"
                                  : "rgba(var(--hudby-surface-3-rgb), 0.8)",
                              }}
                              title={l.enabled ? "On" : "Off"}
                            >
                              <span
                                className="absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all"
                                style={{ left: l.enabled ? "14px" : "2px" }}
                              />
                            </button>
                            <button
                              onClick={() => deleteLink(p.id, idx)}
                              className="hudby-muted flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-danger-rgb),0.1)] hover:text-[rgb(var(--hudby-danger-rgb))]"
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
                            className="w-full flex-1 rounded-lg border px-2.5 py-1.5 text-[12px] outline-none transition-colors"
                            style={{
                              background: "rgb(var(--hudby-surface-2-rgb))",
                              borderColor: "rgb(var(--hudby-border-rgb) / 0.5)",
                              color: "rgb(var(--hudby-text-rgb))",
                            }}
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