import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Trash2, ChevronDown, Link as LinkIcon, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";

const C = {
  bg: "#16131c", border: "#2c2738", borderLit: "#3d3550",
  text: "#e0dce8", muted: "#7b7585", sparkle: "#a695c5", danger: "#f87171",
};

// Shared management UI for link projects — used in the composer popup and Settings.
// Each project groups URLs; enabled links are surfaced to the AI as reference context.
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
      {/* Add project */}
      <div className="flex gap-1.5 px-1.5 pb-2">
        <input
          value={newProject}
          onChange={(e) => setNewProject(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addProject()}
          placeholder="New link project…"
          className="flex-1 rounded-lg border bg-transparent px-2.5 py-1.5 text-[12px] outline-none"
          style={{ borderColor: C.border, color: C.text }}
        />
        <button
          onClick={addProject}
          disabled={!newProject.trim() || saving}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white transition-opacity disabled:opacity-30"
          style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.9), rgba(109,40,217,0.8))" }}
        >
          <Plus size={15} />
        </button>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-5">
          <Loader2 size={16} className="animate-spin" style={{ color: C.muted }} />
        </div>
      ) : projects.length === 0 ? (
        <p className="px-2 py-4 text-center text-[12px]" style={{ color: C.muted }}>
          No link projects yet. Create one to group reference URLs.
        </p>
      ) : (
        <div className="max-h-72 overflow-y-auto px-1.5 pb-1.5 [scrollbar-width:thin]">
          {projects.map((p) => {
            const isOpen = expanded === p.id;
            const enabledCount = (p.links || []).filter((l) => l.enabled).length;
            return (
              <div key={p.id} className="mb-1.5 rounded-lg border" style={{ borderColor: C.border, background: "rgba(255,255,255,0.015)" }}>
                <div className="flex items-center gap-1 px-2 py-1.5">
                  <button
                    onClick={() => setExpanded(isOpen ? null : p.id)}
                    className="flex flex-1 items-center gap-2 text-left"
                  >
                    <motion.span animate={{ rotate: isOpen ? 90 : 0 }} style={{ color: C.muted }}>
                      <ChevronDown size={13} />
                    </motion.span>
                    <span className="truncate text-[12.5px] font-medium" style={{ color: C.text }}>{p.name}</span>
                    <span className="text-[10px]" style={{ color: C.muted }}>
                      {enabledCount}/{(p.links || []).length}
                    </span>
                  </button>
                  <button
                    onClick={() => deleteProject(p.id)}
                    className="flex h-6 w-6 items-center justify-center rounded-md transition-colors hover:bg-[rgba(248,113,113,0.15)]"
                    style={{ color: C.muted }}
                    title="Delete project"
                  >
                    <Trash2 size={12} />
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
                      <div className="px-2 pb-2">
                        {(p.links || []).map((l, idx) => (
                          <div key={idx} className="flex items-center gap-2 rounded-md px-1.5 py-1.5">
                            <LinkIcon size={12} className="shrink-0" style={{ color: C.muted }} />
                            <span className="flex-1 truncate text-[11.5px]" style={{ color: l.enabled ? C.text : C.muted }} title={l.url}>
                              {l.url}
                            </span>
                            <button
                              onClick={() => toggleLink(p.id, idx)}
                              className="relative h-4 w-7 shrink-0 rounded-full transition-colors"
                              style={{ background: l.enabled ? "rgb(139,92,246)" : C.border }}
                              title={l.enabled ? "On" : "Off"}
                            >
                              <span
                                className="absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all"
                                style={{ left: l.enabled ? "14px" : "2px" }}
                              />
                            </button>
                            <button
                              onClick={() => deleteLink(p.id, idx)}
                              className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[rgba(248,113,113,0.15)]"
                              style={{ color: C.muted }}
                              title="Delete link"
                            >
                              <Trash2 size={11} />
                            </button>
                          </div>
                        ))}
                        {(p.links || []).length === 0 && (
                          <p className="px-1.5 py-1.5 text-[11px]" style={{ color: C.muted }}>No links yet.</p>
                        )}
                        <div className="mt-1.5 flex gap-1.5">
                          <input
                            value={newUrl[p.id] || ""}
                            onChange={(e) => setNewUrl((prev) => ({ ...prev, [p.id]: e.target.value }))}
                            onKeyDown={(e) => e.key === "Enter" && addLink(p.id)}
                            placeholder="Add a URL…"
                            className="flex-1 rounded-md border bg-transparent px-2 py-1.5 text-[11.5px] outline-none"
                            style={{ borderColor: C.border, color: C.text }}
                          />
                          <button
                            onClick={() => addLink(p.id)}
                            disabled={!((newUrl[p.id] || "").trim()) || saving}
                            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-white transition-opacity disabled:opacity-30"
                            style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.9), rgba(109,40,217,0.8))" }}
                          >
                            <Plus size={13} />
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