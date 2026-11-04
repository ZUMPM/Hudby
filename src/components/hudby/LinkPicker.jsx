import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link as LinkIcon, FileText, Code2, Upload, Plus, Trash2, Loader2, Check, X, ChevronDown, Search, FolderPlus } from "lucide-react";
import { useChatPalette } from "./chatPalette";
import { base44 } from "@/api/base44Client";
import { supabase } from "@/lib/supabaseClient";

const MAX_SOURCE_CHARS = 60000;
const MAX_CONTEXT_CHARS = 60000;
const TEXT_FILE_ACCEPT = ".txt,.md,.markdown,.csv,.json,.yaml,.yml,.xml,.html,.log,.toml,text/*,application/json";
const EMPTY_SELECTION = { links: {}, files: {}, code: {} };

function Switch({ checked, onClick, label }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onClick}
      className="relative h-[17px] w-[30px] shrink-0 rounded-full transition-colors"
      style={{ background: checked ? "rgb(var(--hudby-accent-rgb))" : "rgba(var(--hudby-surface-3-rgb),.95)" }}>
      <span className="absolute top-[2px] h-[13px] w-[13px] rounded-full bg-white shadow-sm transition-all" style={{ left: checked ? "15px" : "2px" }} />
    </button>
  );
}

export default function LinkPicker({ onEnabledUrlsChange, onSourceContextChange, selection = EMPTY_SELECTION, onSelectionChange }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("links");
  const [linkProjects, setLinkProjects] = useState([]);
  const [sourceProjects, setSourceProjects] = useState([]);
  const [sources, setSources] = useState([]);
  const [codeProjects, setCodeProjects] = useState([]);
  const [codeContent, setCodeContent] = useState({});
  const [loadingLinks, setLoadingLinks] = useState(false);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [loadingCode, setLoadingCode] = useState(false);
  const [linksLoaded, setLinksLoaded] = useState(false);
  const [filesLoaded, setFilesLoaded] = useState(false);
  const [codeLoaded, setCodeLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState("");
  const [newProjectTitle, setNewProjectTitle] = useState("");
  const [textTitle, setTextTitle] = useState("");
  const [textContent, setTextContent] = useState("");
  const [addingToProject, setAddingToProject] = useState("");
  const rootRef = useRef(null);
  const codeLoadingRef = useRef(new Set());
  const C = useChatPalette();
  const currentSelection = selection || EMPTY_SELECTION;

  const activeCount = useMemo(() => {
    let count = 0;
    for (const p of linkProjects) {
      const selected = currentSelection.links?.[p.id];
      if (selected?.enabled) count += (p.links || []).filter((link) => selected.items?.[link.url]).length;
    }
    for (const p of sourceProjects) {
      const selected = currentSelection.files?.[p.id];
      if (selected?.enabled) count += sources.filter((source) => source.project_id === p.id && selected.items?.[source.id]).length;
    }
    count += Object.values(currentSelection.code || {}).filter(Boolean).length;
    return count;
  }, [currentSelection, linkProjects, sourceProjects, sources]);

  useEffect(() => {
    const close = (event) => { if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  const updateSelection = (next) => onSelectionChange?.(next);

  const loadLinks = useCallback(async () => {
    setLoadingLinks(true);
    try {
      const page = await base44.entities.LinkProject.filter({}, { sort: "-created_date", limit: 200 });
      setLinkProjects(page.items || []);
    } catch (e) { setError(e?.message || "Could not load link projects."); setLinkProjects([]); }
    finally { setLoadingLinks(false); setLinksLoaded(true); }
  }, []);

  const loadFiles = useCallback(async () => {
    setLoadingFiles(true);
    try {
      const [projectResult, sourceResult] = await Promise.all([
        supabase.from("source_projects").select("id,title,created_at").order("created_at", { ascending: false }).limit(500),
        supabase.from("user_sources").select("id,project_id,title,content,source_type,mime_type,created_at").order("created_at", { ascending: false }).limit(1000),
      ]);
      if (projectResult.error) throw projectResult.error;
      if (sourceResult.error) throw sourceResult.error;
      setSourceProjects(projectResult.data || []);
      setSources(sourceResult.data || []);
    } catch (e) { setError(e?.message || "Could not load source projects."); }
    finally { setLoadingFiles(false); setFilesLoaded(true); }
  }, []);

  const loadCodeProjects = useCallback(async () => {
    setLoadingCode(true);
    try {
      const result = await base44.functions.invoke("codeBuilder", { action: "list_projects", mode: "code", limit: 200 });
      const rows = (result.data?.projects || []).filter((project) => project.mode === "code" && project.id);
      setCodeProjects(rows);
    } catch (e) { setError(e?.message || "Could not load Code projects."); setCodeProjects([]); }
    finally { setLoadingCode(false); setCodeLoaded(true); }
  }, []);

  useEffect(() => {
    if (!open) return;
    if (tab === "links" && !linksLoaded) loadLinks();
    if (tab === "files" && !filesLoaded) loadFiles();
    if (tab === "code" && !codeLoaded) loadCodeProjects();
  }, [open, tab, linksLoaded, filesLoaded, codeLoaded, loadLinks, loadFiles, loadCodeProjects]);

  useEffect(() => {
    const needsLinks = Object.values(currentSelection.links || {}).some((item) => item?.enabled);
    const needsFiles = Object.values(currentSelection.files || {}).some((item) => item?.enabled);
    const needsCode = Object.values(currentSelection.code || {}).some(Boolean);
    if (needsLinks && !linksLoaded && !loadingLinks) loadLinks();
    if (needsFiles && !filesLoaded && !loadingFiles) loadFiles();
    if (needsCode && !codeLoaded && !loadingCode) loadCodeProjects();
  }, [currentSelection, linksLoaded, filesLoaded, codeLoaded, loadingLinks, loadingFiles, loadingCode, loadLinks, loadFiles, loadCodeProjects]);

  useEffect(() => {
    const missing = codeProjects.filter((project) =>
      currentSelection.code?.[project.id] && !codeContent[project.id] && !codeLoadingRef.current.has(project.id)
    );
    if (!missing.length) return;
    missing.forEach((project) => codeLoadingRef.current.add(project.id));
    Promise.all(missing.map(async (project) => {
      try {
        const full = await base44.entities.CodeProject.get(project.id);
        if (full.mode !== "code") throw new Error("This is not a Code-mode project.");
        const files = Array.isArray(full.code_files) ? full.code_files : [];
        const content = files.filter((file) => file && typeof file.path === "string" && typeof file.content === "string")
          .map((file) => "--- " + file.path + " ---" + "\n" + file.content).join("\n\n").slice(0, MAX_SOURCE_CHARS);
        if (!content.trim()) throw new Error("This Code project has no readable files yet.");
        return { id: project.id, title: full.title || project.title || "Code project", content };
      } catch (error) {
        return { id: project.id, error: error?.message || "Could not load this Code project." };
      }
    })).then((results) => {
      results.forEach((result) => codeLoadingRef.current.delete(result.id));
      const loaded = results.filter((result) => result.content);
      if (loaded.length) setCodeContent((current) => ({
        ...current,
        ...Object.fromEntries(loaded.map((item) => [item.id, { title: item.title, content: item.content }])),
      }));
      const failed = results.find((result) => result.error);
      if (failed) setError(failed.error);
    });
  }, [codeProjects, currentSelection.code, codeContent]);

  useEffect(() => {
    const urls = [];
    for (const project of linkProjects) {
      const config = currentSelection.links?.[project.id];
      if (!config?.enabled) continue;
      for (const link of project.links || []) if (link.url && config.items?.[link.url]) urls.push(link.url);
    }
    onEnabledUrlsChange?.(urls);

    const blocks = [];
    let remaining = MAX_CONTEXT_CHARS;
    for (const project of sourceProjects) {
      const config = currentSelection.files?.[project.id];
      if (!config?.enabled) continue;
      for (const source of sources.filter((item) => item.project_id === project.id)) {
        if (!config.items?.[source.id] || remaining <= 0) continue;
        const value = String(source.content || "").slice(0, Math.min(MAX_SOURCE_CHARS, remaining));
        if (value.trim()) {
          blocks.push("### " + project.title + " / " + source.title + "\n" + value);
          remaining -= value.length;
        }
      }
    }
    for (const [id, enabled] of Object.entries(currentSelection.code || {})) {
      if (!enabled || remaining <= 0) continue;
      const project = codeProjects.find((item) => item.id === id);
      const value = String(codeContent[id]?.content || "").slice(0, remaining);
      if (value.trim()) {
        blocks.push("### Code project: " + (project?.title || codeContent[id]?.title || "Code project") + "\n" + value);
        remaining -= value.length;
      }
    }
    onSourceContextChange?.(blocks.length ? "User-selected source material. Use the actual contents below as reference context when relevant.\n\n" + blocks.join("\n\n") : "");
  }, [currentSelection, linkProjects, sourceProjects, sources, codeProjects, codeContent, onEnabledUrlsChange, onSourceContextChange]);

  const createLinkProject = async () => {
    const name = newProjectTitle.trim();
    if (!name || saving) return;
    setSaving(true); setError("");
    try {
      const created = await base44.entities.LinkProject.create({ name, enabled: true, links: [] });
      setLinkProjects((current) => [created, ...current]);
      setExpanded(created.id);
      setNewProjectTitle("");
    } catch (e) { setError(e?.message || "Could not create link project."); }
    finally { setSaving(false); }
  };

  const createSourceProject = async () => {
    const title = newProjectTitle.trim();
    if (!title || saving) return;
    setSaving(true); setError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData?.user?.id) throw new Error("Sign in to create a source project.");
      const { data, error: insertError } = await supabase.from("source_projects").insert({ user_id: authData.user.id, title }).select("id,title,created_at").single();
      if (insertError) throw insertError;
      setSourceProjects((current) => [data, ...current]);
      setExpanded(data.id);
      setAddingToProject(data.id);
      setNewProjectTitle("");
    } catch (e) { setError(e?.message || "Could not create source project."); }
    finally { setSaving(false); }
  };

  const addLink = async (projectId, rawUrl) => {
    const url = rawUrl.trim();
    if (!url || saving) return;
    const project = linkProjects.find((item) => item.id === projectId);
    if (!project) return;
    const normalized = /^https?:\/\//i.test(url) ? url : "https://" + url;
    if ((project.links || []).some((item) => item.url === normalized)) return;
    setSaving(true); setError("");
    try {
      const updated = await base44.entities.LinkProject.update(projectId, { links: [...(project.links || []), { url: normalized, enabled: true }] });
      setLinkProjects((current) => current.map((item) => item.id === projectId ? updated : item));
    } catch (e) { setError(e?.message || "Could not add link."); }
    finally { setSaving(false); }
  };

  const deleteLink = async (projectId, url) => {
    const project = linkProjects.find((item) => item.id === projectId);
    if (!project) return;
    try {
      const updated = await base44.entities.LinkProject.update(projectId, { links: (project.links || []).filter((item) => item.url !== url) });
      setLinkProjects((current) => current.map((item) => item.id === projectId ? updated : item));
    } catch (e) { setError(e?.message || "Could not remove link."); }
  };

  const deleteLinkProject = async (id) => {
    try {
      await base44.entities.LinkProject.delete(id);
      setLinkProjects((current) => current.filter((item) => item.id !== id));
      const next = { ...currentSelection, links: { ...currentSelection.links } };
      delete next.links[id]; updateSelection(next);
    } catch (e) { setError(e?.message || "Could not delete project."); }
  };

  const addTextSource = async (projectId) => {
    const content = textContent.trim();
    if (!content || saving) return;
    setSaving(true); setError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData?.user?.id) throw new Error("Sign in to save sources.");
      const { data, error: insertError } = await supabase.from("user_sources").insert({
        user_id: authData.user.id, project_id: projectId, title: textTitle.trim() || "Pasted text",
        content: content.slice(0, MAX_SOURCE_CHARS), source_type: "text", enabled: true,
      }).select("id,project_id,title,content,source_type,mime_type,created_at").single();
      if (insertError) throw insertError;
      setSources((current) => [data, ...current]);
      setTextTitle(""); setTextContent(""); setAddingToProject("");
    } catch (e) { setError(e?.message || "Could not save text."); }
    finally { setSaving(false); }
  };

  const addFiles = async (projectId, event) => {
    const files = Array.from(event.target.files || []);
    if (!files.length || saving) return;
    setSaving(true); setError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError) throw authError;
      if (!authData?.user?.id) throw new Error("Sign in to upload files.");
      const additions = [];
      for (const file of files) {
        if (file.size > 1024 * 1024) throw new Error(file.name + " is over the 1 MB text-source limit.");
        if (file.type.startsWith("image/") || file.type === "application/pdf") throw new Error("Images and PDFs need text extraction and are not supported yet.");
        const content = (await file.text()).slice(0, MAX_SOURCE_CHARS);
        const { data, error: insertError } = await supabase.from("user_sources").insert({
          user_id: authData.user.id, project_id: projectId, title: file.name, content,
          source_type: "file", mime_type: file.type || "text/plain", enabled: true,
        }).select("id,project_id,title,content,source_type,mime_type,created_at").single();
        if (insertError) throw insertError;
        additions.push(data);
      }
      if (additions.length) setSources((current) => [...additions, ...current]);
    } catch (e) { setError(e?.message || "Could not upload files."); }
    finally { setSaving(false); event.target.value = ""; }
  };

  const toggleLinkProject = (project) => {
    const previous = currentSelection.links?.[project.id] || { enabled: false, items: {} };
    const enabled = !previous.enabled;
    const items = { ...previous.items };
    if (enabled && Object.keys(previous.items || {}).length === 0) for (const link of project.links || []) items[link.url] = true;
    updateSelection({ ...currentSelection, links: { ...currentSelection.links, [project.id]: { enabled, items } } });
  };

  const toggleLinkItem = (project, url) => {
    const previous = currentSelection.links?.[project.id] || { enabled: false, items: {} };
    const items = { ...previous.items, [url]: !previous.items?.[url] };
    updateSelection({ ...currentSelection, links: { ...currentSelection.links, [project.id]: { enabled: true, items } } });
  };

  const toggleSourceProject = (project) => {
    const previous = currentSelection.files?.[project.id] || { enabled: false, items: {} };
    const enabled = !previous.enabled;
    const items = { ...previous.items };
    if (enabled && Object.keys(previous.items || {}).length === 0) for (const source of sources.filter((item) => item.project_id === project.id)) items[source.id] = true;
    updateSelection({ ...currentSelection, files: { ...currentSelection.files, [project.id]: { enabled, items } } });
  };

  const toggleSourceItem = (project, source) => {
    const previous = currentSelection.files?.[project.id] || { enabled: false, items: {} };
    const items = { ...previous.items, [source.id]: !previous.items?.[source.id] };
    updateSelection({ ...currentSelection, files: { ...currentSelection.files, [project.id]: { enabled: true, items } } });
  };

  const toggleCodeProject = (project) => {
    const selected = !!currentSelection.code?.[project.id];
    updateSelection({ ...currentSelection, code: { ...currentSelection.code, [project.id]: !selected } });
  };

  const toggleSavedSource = async (source) => {
    const enabled = !source.enabled;
    setSources((current) => current.map((item) => item.id === source.id ? { ...item, enabled } : item));
    const { error: updateError } = await supabase.from("user_sources").update({ enabled }).eq("id", source.id);
    if (updateError) setError(updateError.message);
  };

  const visibleLinks = linkProjects.filter((project) => (project.name || "").toLowerCase().includes(search.toLowerCase()) || (project.links || []).some((link) => (link.url || "").toLowerCase().includes(search.toLowerCase())));
  const visibleSourceProjects = sourceProjects.filter((project) => project.title.toLowerCase().includes(search.toLowerCase()) || sources.some((source) => source.project_id === project.id && source.title.toLowerCase().includes(search.toLowerCase())));
  const visibleCodeProjects = codeProjects.filter((project) => (project.title || "Untitled Code project").toLowerCase().includes(search.toLowerCase()));

  const tabs = [
    { id: "links", label: "Links", icon: LinkIcon, count: linkProjects.length },
    { id: "files", label: "Files & Text", icon: FileText, count: sourceProjects.length },
    { id: "code", label: "Code", icon: Code2, count: codeProjects.length },
  ];

  const projectInput = (
    <div className="flex items-center gap-1.5">
      <input value={newProjectTitle} onChange={(event) => setNewProjectTitle(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && (tab === "links" ? createLinkProject() : createSourceProject())}
        placeholder="New source project…"
        className="hudby-border hudby-surface-2 hudby-text min-w-0 flex-1 rounded-lg border px-2.5 py-[7px] text-[11px] outline-none" />
      <button type="button" onClick={tab === "links" ? createLinkProject : createSourceProject} disabled={!newProjectTitle.trim() || saving}
        className="hudby-glass-btn flex h-[30px] w-[32px] shrink-0 items-center justify-center rounded-lg disabled:opacity-40" title="Create project">
        {saving ? <Loader2 size={12} className="animate-spin" /> : <FolderPlus size={13} />}
      </button>
    </div>
  );

  return (
    <div className="relative" ref={rootRef}>
      <motion.button whileHover={{ scale: 1.06 }} whileTap={{ scale: 0.95 }} onClick={() => setOpen((value) => !value)}
        title="Sources" aria-label="Sources" className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
        style={{ color: activeCount ? C.sparkle : C.icon, background: activeCount ? "rgba(139,92,246,0.16)" : "transparent" }}>
        <LinkIcon size={16} />
        {activeCount > 0 && <span className="absolute ml-6 -mt-6 flex h-4 min-w-4 items-center justify-center rounded-full px-1 text-[9px] font-semibold text-white" style={{ background: "rgb(var(--hudby-accent-rgb))" }}>{activeCount > 99 ? "99+" : activeCount}</span>}
      </motion.button>
      <AnimatePresence>
        {open && (
          <motion.div initial={{ opacity: 0, y: 7, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 6, scale: 0.98 }}
            transition={{ duration: 0.14 }} className="hudby-popover-panel absolute bottom-full left-0 z-50 mb-2 w-[min(350px,calc(100vw-28px))] overflow-hidden rounded-xl border hudby-surface hudby-border shadow-2xl">
            <div className="flex items-center justify-between border-b px-3 py-2 hudby-border">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: "rgba(139,92,246,.12)", color: C.sparkle }}><LinkIcon size={13} /></div>
                <div className="min-w-0"><div className="hudby-text-bright text-[11.5px] font-semibold">Sources</div><div className="hudby-muted text-[9.5px]">{activeCount ? activeCount + " selected for this chat" : "Choose context for this chat"}</div></div>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="hudby-muted flex h-6 w-6 items-center justify-center rounded-md"><X size={13} /></button>
            </div>
            <div className="hudby-popup-tabs grid grid-cols-3 gap-1 border-b px-2 py-1 hudby-border" style={{ background: "rgb(var(--hudby-surface-2-rgb))" }}>
              {tabs.map(({ id, label, icon: Icon, count }) => (
                <button key={id} type="button" onClick={() => { setTab(id); setSearch(""); }}
                  className={`flex items-center justify-center gap-1 rounded-md px-1.5 py-[7px] text-[10.5px] font-medium transition-colors ${tab === id ? "hudby-text-bright" : "hudby-muted"}`}
                  style={tab === id ? { background: "rgba(var(--hudby-accent-rgb),.13)" } : undefined}>
                  <Icon size={11} />{label}<span className="text-[9px] opacity-60">{count || ""}</span>
                </button>
              ))}
            </div>
            <div className="hudby-popup-search flex items-center gap-1.5 border-b px-2.5 py-2 hudby-border">
              <Search size={12} className="hudby-muted shrink-0" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search projects and sources…" className="hudby-search-input hudby-text min-w-0 flex-1 bg-transparent text-[10.5px] outline-none" />
              {search && <button onClick={() => setSearch("")} className="hudby-muted"><X size={11} /></button>}
            </div>
            <div className="max-h-[390px] overflow-y-auto px-2.5 py-2">
              {tab !== "code" && <div className="mb-2">{projectInput}</div>}
              {error && <div className="mb-2 rounded-md px-2 py-1.5 text-[10px]" style={{ background: "rgba(var(--hudby-danger-rgb),.08)", color: "rgb(var(--hudby-danger-rgb))" }}>{error}</div>}

              {tab === "links" && (loadingLinks ? <div className="flex justify-center py-6"><Loader2 size={14} className="animate-spin hudby-muted" /></div> : visibleLinks.length === 0 ? <p className="hudby-muted py-5 text-center text-[10.5px]">{search ? "No matching projects." : "Create a source project to group reference links."}</p> : (
                <div className="space-y-1.5">
                  {visibleLinks.map((project) => {
                    const config = currentSelection.links?.[project.id] || { enabled: false, items: {} };
                    const expandedNow = expanded === project.id;
                    const selected = (project.links || []).filter((link) => config.enabled && config.items?.[link.url]).length;
                    return <div key={project.id} className="overflow-hidden rounded-lg border hudby-border" style={{ background: "rgb(var(--hudby-surface-2-rgb))" }}>
                      <div className="flex items-center gap-2 px-2.5 py-2">
                        <button onClick={() => setExpanded(expandedNow ? "" : project.id)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
                          <ChevronDown size={12} className={`hudby-muted shrink-0 transition-transform ${expandedNow ? "rotate-180" : ""}`} />
                          <span className="hudby-text min-w-0 flex-1 truncate text-[10.8px] font-medium">{project.name || "Untitled project"}</span>
                          <span className="hudby-muted text-[9px]">{selected}/{(project.links || []).length}</span>
                        </button>
                        <Switch checked={config.enabled} onClick={() => toggleLinkProject(project)} label={"Toggle " + project.name} />
                        <button onClick={() => deleteLinkProject(project.id)} className="hudby-muted flex h-5 w-5 items-center justify-center" title="Delete project"><Trash2 size={10} /></button>
                      </div>
                      <AnimatePresence>{expandedNow && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="space-y-1 border-t px-2.5 py-2 hudby-border">
                          {(project.links || []).map((link) => {
                            const checked = !!config.items?.[link.url];
                            return <div key={link.url} className="flex items-center gap-2 py-1">
                              <LinkIcon size={10} className="hudby-muted shrink-0" />
                              <span className={`min-w-0 flex-1 truncate text-[10px] ${checked && config.enabled ? "hudby-text" : "hudby-muted"}`} title={link.url}>{link.url}</span>
                              <Switch checked={checked} onClick={() => toggleLinkItem(project, link.url)} label={"Toggle " + link.url} />
                              <button onClick={() => deleteLink(project.id, link.url)} className="hudby-muted flex h-5 w-5 items-center justify-center"><Trash2 size={9} /></button>
                            </div>;
                          })}
                          <form onSubmit={(event) => { event.preventDefault(); const form = event.currentTarget; const value = form.elements.namedItem("url")?.value || ""; addLink(project.id, value).then(() => form.reset()); }}
                            className="flex gap-1.5 pt-1">
                            <input name="url" placeholder="Add URL…" className="hudby-border hudby-surface hudby-text min-w-0 flex-1 rounded-md border px-2 py-1.5 text-[10px] outline-none" />
                            <button type="submit" disabled={saving} className="hudby-glass-btn flex h-7 w-7 items-center justify-center rounded-md"><Plus size={11} /></button>
                          </form>
                        </div>
                      </motion.div>}</AnimatePresence>
                    </div>;
                  })}
                </div>
              ))}

              {tab === "files" && (loadingFiles ? <div className="flex justify-center py-6"><Loader2 size={14} className="animate-spin hudby-muted" /></div> : visibleSourceProjects.length === 0 ? <p className="hudby-muted py-5 text-center text-[10.5px]">{search ? "No matching projects." : "Create a source project to organize text and files."}</p> : (
                <div className="space-y-1.5">
                  {visibleSourceProjects.map((project) => {
                    const config = currentSelection.files?.[project.id] || { enabled: false, items: {} };
                    const expandedNow = expanded === project.id;
                    const projectSources = sources.filter((source) => source.project_id === project.id);
                    const selected = projectSources.filter((source) => config.enabled && config.items?.[source.id]).length;
                    return <div key={project.id} className="overflow-hidden rounded-lg border hudby-border" style={{ background: "rgb(var(--hudby-surface-2-rgb))" }}>
                      <div className="flex items-center gap-2 px-2.5 py-2">
                        <button onClick={() => setExpanded(expandedNow ? "" : project.id)} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
                          <ChevronDown size={12} className={`hudby-muted shrink-0 transition-transform ${expandedNow ? "rotate-180" : ""}`} />
                          <span className="hudby-text min-w-0 flex-1 truncate text-[10.8px] font-medium">{project.title}</span>
                          <span className="hudby-muted text-[9px]">{selected}/{projectSources.length}</span>
                        </button>
                        <Switch checked={config.enabled} onClick={() => toggleSourceProject(project)} label={"Toggle " + project.title} />
                        <button onClick={async () => { const { error: removeError } = await supabase.from("source_projects").delete().eq("id", project.id); if (removeError) setError(removeError.message); else { setSourceProjects((list) => list.filter((item) => item.id !== project.id)); setSources((list) => list.filter((item) => item.project_id !== project.id)); } }} className="hudby-muted flex h-5 w-5 items-center justify-center" title="Delete project"><Trash2 size={10} /></button>
                      </div>
                      <AnimatePresence>{expandedNow && <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                        <div className="space-y-1 border-t px-2.5 py-2 hudby-border">
                          {projectSources.map((source) => {
                            const checked = !!config.items?.[source.id];
                            return <div key={source.id} className="flex items-center gap-2 py-1">
                              <FileText size={10} className="hudby-muted shrink-0" />
                              <span className={`min-w-0 flex-1 truncate text-[10px] ${checked && config.enabled ? "hudby-text" : "hudby-muted"}`} title={source.title}>{source.title}</span>
                              <Switch checked={checked} onClick={() => toggleSourceItem(project, source)} label={"Toggle " + source.title} />
                              <button onClick={async () => { const { error: removeError } = await supabase.from("user_sources").delete().eq("id", source.id); if (removeError) setError(removeError.message); else setSources((list) => list.filter((item) => item.id !== source.id)); }} className="hudby-muted flex h-5 w-5 items-center justify-center" title="Delete source"><Trash2 size={9} /></button>
                            </div>;
                          })}
                          {addingToProject === project.id ? (
                            <div className="space-y-1.5 border-t pt-2 hudby-border">
                              <input value={textTitle} onChange={(event) => setTextTitle(event.target.value)} placeholder="Source title (optional)" className="hudby-border hudby-surface hudby-text w-full rounded-md border px-2 py-1.5 text-[10px] outline-none" />
                              <textarea value={textContent} onChange={(event) => setTextContent(event.target.value)} rows={3} placeholder="Paste text, notes, documentation…" className="hudby-border hudby-surface hudby-text w-full resize-y rounded-md border px-2 py-1.5 text-[10px] outline-none" />
                              <div className="flex items-center justify-between gap-2">
                                <label className="hudby-glass-btn flex cursor-pointer items-center gap-1 rounded-md px-2 py-1.5 text-[10px]"><Upload size={10} /> Upload files<input type="file" multiple accept={TEXT_FILE_ACCEPT} disabled={saving} onChange={(event) => addFiles(project.id, event)} className="hidden" /></label>
                                <div className="flex gap-1.5">
                                  <button onClick={() => { setAddingToProject(""); setTextTitle(""); setTextContent(""); }} className="hudby-muted px-2 py-1 text-[10px]">Cancel</button>
                                  <button onClick={() => addTextSource(project.id)} disabled={!textContent.trim() || saving} className="hudby-glass-btn rounded-md px-2 py-1 text-[10px] disabled:opacity-40">{saving ? "Saving…" : "Save text"}</button>
                                </div>
                              </div>
                              <p className="hudby-muted text-[9px]">Multiple uploaded files are grouped in this project. Text files up to 1 MB each.</p>
                            </div>
                          ) : <button onClick={() => { setAddingToProject(project.id); setTextTitle(""); setTextContent(""); }} className="hudby-muted flex items-center gap-1 pt-1 text-[10px]"><Plus size={10} /> Add text or files</button>}
                        </div>
                      </motion.div>}</AnimatePresence>
                    </div>;
                  })}
                </div>
              ))}

              {tab === "code" && (loadingCode ? <div className="flex justify-center py-6"><Loader2 size={14} className="animate-spin hudby-muted" /></div> : visibleCodeProjects.length === 0 ? <p className="hudby-muted py-5 text-center text-[10.5px]">{search ? "No matching Code projects." : "No Code-mode projects found yet."}</p> : (
                <div className="space-y-1">
                  <p className="hudby-muted px-1 pb-1 text-[9.5px]">Projects from the Code side of the /code switcher. All start off.</p>
                  {visibleCodeProjects.map((project) => {
                    const checked = !!currentSelection.code?.[project.id];
                    return <div key={project.id} className="flex items-center gap-2 rounded-lg border px-2.5 py-2 hudby-border" style={{ background: "rgb(var(--hudby-surface-2-rgb))" }}>
                      <Code2 size={11} className="hudby-muted shrink-0" />
                      <div className="min-w-0 flex-1"><div className={`truncate text-[10.8px] font-medium ${checked ? "hudby-text-bright" : "hudby-muted"}`}>{project.title || "Untitled Code project"}</div><div className="hudby-muted truncate text-[9px]">{project.updated_date ? new Date(project.updated_date).toLocaleDateString() : "Code project"}</div></div>
                      <Switch checked={checked} onClick={() => toggleCodeProject(project)} label={"Use " + (project.title || "Code project")} />
                    </div>;
                  })}
                </div>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
