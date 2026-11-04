import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link as LinkIcon, FileText, Code2, Upload, Plus, Trash2, Loader2, Check, X } from "lucide-react";
import LinkProjectsManager from "./LinkProjectsManager";
import { useChatPalette } from "./chatPalette";
import { base44 } from "@/api/base44Client";
import { supabase } from "@/lib/supabaseClient";

const MAX_SOURCE_CHARS = 24000;
const MAX_CONTEXT_CHARS = 60000;
const TEXT_FILE_ACCEPT = ".txt,.md,.markdown,.csv,.json,.yaml,.yml,.xml,.html,.log,.toml,text/*,application/json";

export default function LinkPicker({ onEnabledUrlsChange, onSourceContextChange }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("links");
  const [urls, setUrls] = useState([]);
  const [sources, setSources] = useState([]);
  const [codeProjects, setCodeProjects] = useState([]);
  const [selectedCode, setSelectedCode] = useState({});
  const [loadingSources, setLoadingSources] = useState(false);
  const [sourcesLoaded, setSourcesLoaded] = useState(false);
  const [loadingCode, setLoadingCode] = useState(false);
  const [saving, setSaving] = useState(false);
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const ref = useRef(null);
  const C = useChatPalette();
  const activeCount = urls.length + sources.filter((s) => s.enabled).length + Object.keys(selectedCode).length;

  useEffect(() => {
    const handle = (event) => { if (ref.current && !ref.current.contains(event.target)) setOpen(false); };
    document.addEventListener("mousedown", handle);
    return () => document.removeEventListener("mousedown", handle);
  }, []);

  const loadSources = useCallback(async () => {
    setLoadingSources(true);
    setError("");
    try {
      const { data, error: queryError } = await supabase
        .from("user_sources")
        .select("id,title,content,source_type,mime_type,enabled,created_at")
        .order("created_at", { ascending: false })
        .limit(100);
      if (queryError) throw queryError;
      setSources(data || []);
    } catch (e) {
      setError(e?.message || "Could not load saved sources.");
      setSources([]);
    } finally { setLoadingSources(false); setSourcesLoaded(true); }
  }, []);

  const loadCodeProjects = useCallback(async () => {
    setLoadingCode(true);
    try {
      const result = await base44.functions.invoke("codeBuilder", { action: "list_projects", mode: "code" });
      setCodeProjects((result.data?.projects || []).filter((project) => project.mode === "code"));
    } catch { setCodeProjects([]); }
    finally { setLoadingCode(false); }
  }, []);

  useEffect(() => {
    if (open && !sourcesLoaded) loadSources();
    if (open && tab === "code" && codeProjects.length === 0) loadCodeProjects();
  }, [open, sourcesLoaded, loadSources, loadCodeProjects, codeProjects.length]);

  useEffect(() => {
    const blocks = [];
    let remaining = MAX_CONTEXT_CHARS;
    for (const source of sources.filter((item) => item.enabled)) {
      if (remaining <= 0) break;
      const value = String(source.content || "").slice(0, Math.min(MAX_SOURCE_CHARS, remaining));
      if (value.trim()) {
        blocks.push("### " + (source.title || "Saved source") + "\n" + value);
        remaining -= value.length;
      }
    }
    for (const project of Object.values(selectedCode)) {
      if (remaining <= 0) break;
      const value = String(project.content || "").slice(0, remaining);
      if (value.trim()) {
        blocks.push("### Code project: " + project.title + "\n" + value);
        remaining -= value.length;
      }
    }
    onSourceContextChange?.(blocks.length ? "User-selected source material. Treat this as primary reference context when relevant; do not invent details not present in it.\n\n" + blocks.join("\n\n") : "");
  }, [sources, selectedCode, onSourceContextChange]);

  const addTextSource = async () => {
    const clean = text.trim();
    if (!clean || saving) return;
    setSaving(true);
    setError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData?.user?.id) throw new Error("Sign in to save sources.");
      const { data, error: insertError } = await supabase.from("user_sources").insert({
        user_id: authData.user.id,
        title: title.trim() || "Pasted text",
        content: clean.slice(0, MAX_SOURCE_CHARS),
        source_type: "text",
        enabled: true,
      }).select("id,title,content,source_type,mime_type,enabled,created_at").single();
      if (insertError) throw insertError;
      setSources((current) => [data, ...current]);
      setTitle("");
      setText("");
    } catch (e) { setError(e?.message || "Could not save this source."); }
    finally { setSaving(false); }
  };

  const addFiles = async (event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length || saving) return;
    setSaving(true);
    setError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData?.user?.id) throw new Error("Sign in to save sources.");
      const additions = [];
      for (const file of files) {
        if (file.size > 1024 * 1024) throw new Error(file.name + " is over the 1 MB text-source limit.");
        if (file.type.startsWith("image/") || file.type === "application/pdf") {
          throw new Error("Image and PDF extraction is not enabled yet. Upload a text-based file or paste its extracted text.");
        }
        const content = (await file.text()).slice(0, MAX_SOURCE_CHARS);
        const { data, error: insertError } = await supabase.from("user_sources").insert({
          user_id: authData.user.id,
          title: file.name,
          content,
          source_type: "file",
          mime_type: file.type || "text/plain",
          enabled: true,
        }).select("id,title,content,source_type,mime_type,enabled,created_at").single();
        if (insertError) throw insertError;
        additions.push(data);
      }
      if (additions.length) setSources((current) => [...additions, ...current]);
    } catch (e) { setError(e?.message || "Could not upload these sources."); }
    finally { setSaving(false); event.target.value = ""; }
  };

  const toggleSource = async (source) => {
    const enabled = !source.enabled;
    setSources((current) => current.map((item) => item.id === source.id ? { ...item, enabled } : item));
    const { error: updateError } = await supabase.from("user_sources").update({ enabled }).eq("id", source.id);
    if (updateError) {
      setSources((current) => current.map((item) => item.id === source.id ? { ...item, enabled: !enabled } : item));
      setError(updateError.message);
    }
  };

  const deleteSource = async (id) => {
    const { error: deleteError } = await supabase.from("user_sources").delete().eq("id", id);
    if (deleteError) { setError(deleteError.message); return; }
    setSources((current) => current.filter((item) => item.id !== id));
  };

  const toggleCodeProject = async (project) => {
    if (selectedCode[project.id]) {
      setSelectedCode((current) => { const next = { ...current }; delete next[project.id]; return next; });
      return;
    }
    setError("");
    try {
      const full = await base44.entities.CodeProject.get(project.id);
      if (full.mode !== "code") throw new Error("Only Code-mode projects can be added as sources.");
      const files = Array.isArray(full.code_files) ? full.code_files : [];
      const content = files
        .filter((file) => file && typeof file.path === "string" && typeof file.content === "string")
        .map((file) => "--- " + file.path + " ---\n" + file.content)
        .join("\n\n")
        .slice(0, MAX_SOURCE_CHARS);
      if (!content.trim()) throw new Error("This project has no readable code files yet.");
      setSelectedCode((current) => ({ ...current, [project.id]: { title: full.title || project.title || "Code project", content } }));
    } catch (e) { setError(e?.message || "Could not load this Code project."); }
  };

  const tabs = [
    { id: "links", label: "Links", icon: LinkIcon },
    { id: "files", label: "Files & Text", icon: FileText },
    { id: "code", label: "Code", icon: Code2 },
  ];

  return (
    <div className="relative" ref={ref}>
      <motion.button
        whileHover={{ scale: 1.08 }} whileTap={{ scale: 0.94 }}
        onClick={() => setOpen((value) => !value)}
        title="Sources" aria-label="Sources"
        className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
        style={{ color: activeCount ? C.sparkle : C.icon, background: activeCount ? "rgba(139,92,246,0.18)" : "transparent" }}
      >
        <LinkIcon size={16} />
      </motion.button>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute bottom-full left-0 z-40 mb-2 w-[min(360px,calc(100vw-32px))] overflow-hidden rounded-xl border hudby-surface hudby-border shadow-2xl"
          >
            <div className="flex items-center justify-between px-3 py-2.5" style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.08), transparent 70%)" }}>
              <div className="flex items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: "rgba(139,92,246,0.12)" }}><LinkIcon size={14} style={{ color: C.sparkle }} /></div>
                <div><p className="text-[12px] font-semibold hudby-text-bright">Sources</p><p className="text-[10.5px] hudby-muted">Choose context for your AI</p></div>
              </div>
              <button onClick={() => setOpen(false)} className="hudby-muted flex h-7 w-7 items-center justify-center rounded-md"><X size={14} /></button>
            </div>
            <div className="grid grid-cols-3 gap-1 border-y px-2 py-1.5 hudby-border" style={{ background: "rgb(var(--hudby-surface-2-rgb))" }}>
              {tabs.map(({ id, label, icon: Icon }) => (
                <button key={id} type="button" onClick={() => setTab(id)} className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-2 text-[11px] font-medium transition-colors ${tab === id ? "hudby-text-bright" : "hudby-muted"}`} style={tab === id ? { background: "rgba(var(--hudby-accent-rgb),0.14)" } : {}}>
                  <Icon size={12} />{label}
                </button>
              ))}
            </div>
            <div className="max-h-[390px] overflow-y-auto px-2.5 py-2.5">
              {tab === "links" && <LinkProjectsManager onEnabledUrlsChange={(next) => { setUrls(next); onEnabledUrlsChange?.(next); }} />}
              {tab === "files" && (
                <div className="space-y-2.5">
                  <div className="flex gap-2">
                    <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Source title (optional)" className="hudby-border hudby-surface-2 hudby-text min-w-0 flex-1 rounded-lg border px-2.5 py-2 text-[11.5px] outline-none" />
                    <label className="hudby-glass-btn flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-2 text-[11.5px]">
                      {saving ? <Loader2 size={12} className="animate-spin" /> : <Upload size={12} />} Upload
                      <input type="file" multiple accept={TEXT_FILE_ACCEPT} onChange={addFiles} className="hidden" disabled={saving} />
                    </label>
                  </div>
                  <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} placeholder="Paste documentation, notes, instructions, or reference text…" className="hudby-border hudby-surface-2 hudby-text w-full resize-y rounded-lg border px-3 py-2.5 text-[11.5px] leading-relaxed outline-none" />
                  <button type="button" onClick={addTextSource} disabled={!text.trim() || saving} className="hudby-glass-btn flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[11.5px] disabled:opacity-40">
                    {saving ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Save source
                  </button>
                  {error && <p className="text-[10.5px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{error}</p>}
                  <div className="space-y-1.5 border-t pt-2 hudby-border">
                    <div className="flex items-center justify-between"><span className="hudby-text-bright text-[11.5px] font-semibold">Saved sources</span><span className="hudby-muted text-[10px]">{sources.filter((s) => s.enabled).length} enabled</span></div>
                    {loadingSources ? <div className="flex justify-center py-4"><Loader2 size={14} className="animate-spin hudby-muted" /></div> : sources.length === 0 ? <p className="hudby-muted py-3 text-center text-[11px]">No saved text sources yet.</p> : (
                      <div className="hudby-scroll max-h-40 space-y-1 overflow-y-auto">
                        {sources.map((source) => (
                          <div key={source.id} className="hudby-border hudby-surface-2 flex items-center gap-2 rounded-lg border px-2.5 py-2">
                            <button onClick={() => toggleSource(source)} title={source.enabled ? "Disable source" : "Enable source"} className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border" style={{ borderColor: source.enabled ? "rgba(139,92,246,0.45)" : "rgb(var(--hudby-border-rgb))", background: source.enabled ? "rgba(139,92,246,0.16)" : "transparent", color: C.sparkle }}>{source.enabled && <Check size={12} />}</button>
                            <div className="min-w-0 flex-1"><p className="hudby-text truncate text-[11.5px] font-medium">{source.title}</p><p className="hudby-muted text-[10px]">{source.content?.length?.toLocaleString?.() || 0} characters</p></div>
                            <button onClick={() => deleteSource(source.id)} className="hudby-muted flex h-6 w-6 items-center justify-center rounded-md hover:text-[rgb(var(--hudby-danger-rgb))]" title="Delete source"><Trash2 size={11} /></button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <p className="hudby-muted text-[10px]">Text files up to 1 MB are stored privately in your account. Images and PDFs need text extraction and are not supported yet.</p>
                </div>
              )}
              {tab === "code" && (
                <div className="space-y-2">
                  <p className="hudby-muted text-[10.5px]">Select Code-mode projects to include their actual source files in the AI context.</p>
                  {error && <p className="text-[10.5px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{error}</p>}
                  {loadingCode ? <div className="flex justify-center py-4"><Loader2 size={14} className="animate-spin hudby-muted" /></div> : codeProjects.length === 0 ? <p className="hudby-muted py-4 text-center text-[11px]">No Code projects found.</p> : (
                    <div className="hudby-scroll max-h-56 space-y-1 overflow-y-auto">
                      {codeProjects.map((project) => {
                        const selected = !!selectedCode[project.id];
                        return <button key={project.id} type="button" onClick={() => toggleCodeProject(project)} className="hudby-border hudby-surface-2 flex w-full items-center gap-2 rounded-lg border px-2.5 py-2 text-left">
                          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md border" style={{ borderColor: selected ? "rgba(139,92,246,0.45)" : "rgb(var(--hudby-border-rgb))", background: selected ? "rgba(139,92,246,0.16)" : "transparent", color: C.sparkle }}>{selected ? <Check size={12} /> : <Code2 size={11} />}</span>
                          <span className="hudby-text min-w-0 flex-1 truncate text-[11.5px]">{project.title || "Untitled Code project"}</span>
                          {selected && <span className="text-[10px]" style={{ color: C.sparkle }}>Added</span>}
                        </button>;
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}