import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link as LinkIcon, ChevronDown, Loader2, Plus, Globe } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Bot-specific link picker: shows the user's link projects in a popup and
// lets them toggle individual URLs on/off for THIS bot. Selected URLs are
// stored on the bot as `knowledge_links` (passed via value/onChange).
// Unlike the chat composer's LinkPicker, toggles here are bot-specific —
// they don't modify the global LinkProject entities.
export default function BotLinkPicker({ value = [], onChange }) {
  const [open, setOpen] = useState(false);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(null);
  const [newProject, setNewProject] = useState("");
  const [newUrl, setNewUrl] = useState({});
  const [saving, setSaving] = useState(false);
  const ref = useRef(null);

  const selected = new Set(value);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const page = await base44.entities.LinkProject.filter({}, { sort: "-created_date", limit: 100 });
      setProjects(page.items || []);
    } catch { setProjects([]); }
    finally { setLoading(false); }
  }, []);

  useEffect(() => { if (open && loading) load(); }, [open, load, loading]);

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const toggle = (url) => {
    if (selected.has(url)) {
      onChange?.(value.filter((u) => u !== url));
    } else {
      onChange?.([...value, url]);
    }
  };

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
      // Auto-select the new link for this bot
      onChange?.([...value, normalized]);
    } finally { setSaving(false); }
  };

  const activeCount = value.length;

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="hudby-border hudby-surface-2 hudby-text flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.3)]"
        style={activeCount ? { borderColor: "rgba(var(--hudby-accent-rgb),0.4)", background: "rgba(var(--hudby-accent-rgb),0.06)" } : {}}
      >
        <LinkIcon size={14} style={{ color: activeCount ? "rgb(var(--hudby-accent-rgb))" : undefined }} />
        <span>Link projects</span>
        {activeCount > 0 && (
          <span className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-white" style={{ background: "rgb(var(--hudby-accent-rgb))" }}>
            {activeCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className="hudby-surface hudby-border hudby-scroll absolute z-50 mt-1.5 w-80 overflow-hidden rounded-xl border shadow-2xl"
          >
            <div className="border-b px-3 py-2" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)" }}>
              <p className="hudby-text-bright text-[12px] font-semibold">Link projects</p>
              <p className="hudby-muted mt-0.5 text-[11px]">Toggle URLs on to feed them as reference context to this bot.</p>
            </div>

            {/* Add project */}
            <div className="flex gap-1.5 border-b p-2" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)" }}>
              <input
                value={newProject}
                onChange={(e) => setNewProject(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addProject()}
                placeholder="New link project…"
                className="hudby-border hudby-surface-2 hudby-text flex-1 rounded-lg border px-2.5 py-1.5 text-[12px] outline-none"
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
                <Loader2 size={16} className="animate-spin hudby-muted" />
              </div>
            ) : projects.length === 0 ? (
              <p className="hudby-muted px-3 py-4 text-center text-[12px]">
                No link projects yet. Create one above to group reference URLs.
              </p>
            ) : (
              <div className="max-h-64 overflow-y-auto p-1.5">
                {projects.map((p) => {
                  const isOpen = expanded === p.id;
                  const links = p.links || [];
                  const selectedCount = links.filter((l) => selected.has(l.url)).length;
                  return (
                    <div key={p.id} className="mb-1.5 rounded-lg border" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)" }}>
                      <button
                        onClick={() => setExpanded(isOpen ? null : p.id)}
                        className="hudby-text-bright flex w-full items-center gap-2 px-2 py-1.5 text-left"
                      >
                        <motion.span animate={{ rotate: isOpen ? 90 : 0 }} className="hudby-muted">
                          <ChevronDown size={13} />
                        </motion.span>
                        <span className="flex-1 truncate text-[12.5px] font-medium">{p.name}</span>
                        {selectedCount > 0 && (
                          <span className="rounded-full px-1.5 py-0.5 text-[10px] font-semibold text-white" style={{ background: "rgb(var(--hudby-accent-rgb))" }}>
                            {selectedCount}
                          </span>
                        )}
                      </button>

                      <AnimatePresence>
                        {isOpen && (
                          <motion.div
                            initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }}
                            className="overflow-hidden"
                          >
                            <div className="px-2 pb-2">
                              {links.map((l, idx) => {
                                const isOn = selected.has(l.url);
                                return (
                                  <div key={idx} className="flex items-center gap-2 rounded-md px-1.5 py-1.5">
                                    <Globe size={12} className="hudby-muted shrink-0" />
                                    <span
                                      className="flex-1 truncate text-[11.5px]"
                                      style={{ color: isOn ? "rgb(var(--hudby-text-bright-rgb))" : "rgb(var(--hudby-muted-rgb))" }}
                                      title={l.url}
                                    >
                                      {l.url}
                                    </span>
                                    <button
                                      onClick={() => toggle(l.url)}
                                      className="relative h-4 w-7 shrink-0 rounded-full transition-colors"
                                      style={{ background: isOn ? "rgb(var(--hudby-accent-rgb))" : "rgb(var(--hudby-border-rgb))" }}
                                      title={isOn ? "On" : "Off"}
                                    >
                                      <span
                                        className="absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all"
                                        style={{ left: isOn ? "14px" : "2px" }}
                                      />
                                    </button>
                                  </div>
                                );
                              })}
                              {links.length === 0 && (
                                <p className="hudby-muted px-1.5 py-1.5 text-[11px]">No links yet.</p>
                              )}
                              <div className="mt-1.5 flex gap-1.5">
                                <input
                                  value={newUrl[p.id] || ""}
                                  onChange={(e) => setNewUrl((prev) => ({ ...prev, [p.id]: e.target.value }))}
                                  onKeyDown={(e) => e.key === "Enter" && addLink(p.id)}
                                  placeholder="Add a URL…"
                                  className="hudby-border hudby-surface-2 hudby-text flex-1 rounded-md border px-2 py-1.5 text-[11.5px] outline-none"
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
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}