import { useCallback, useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Code2, FileText, Link as LinkIcon, Plus, Search, Trash2, Upload, X, Loader2, ExternalLink, Tag, ChevronLeft, ChevronRight, ArrowLeft, Github } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { supabase } from "@/lib/supabaseClient";

const MAX_SOURCE_CHARS = 60000;
const MAX_FILE_BYTES = 20 * 1024 * 1024;
const ACCEPT = "*/*";
const PAGE_SIZE = 15;
const TAG_COLORS = ["#8b5cf6", "#0ea5e9", "#10b981", "#f59e0b", "#ec4899", "#f97316", "#64748b", "#14b8a6"];

const TYPE_META = {
  code: { label: "Code", icon: Code2 },
  link: { label: "Link", icon: LinkIcon },
  file: { label: "File", icon: FileText },
  text: { label: "Text", icon: FileText },
};

function sourceDetail(source) {
  if (source.source_type === "link") return source.source_url || source.detail || "";
  if (source.source_type === "file") return source.mime_type || source.detail || "Uploaded file";
  if (source.source_type === "code") return source.detail || "Code project";
  return source.detail || (source.content ? source.content.length.toLocaleString() + " characters" : "Saved text");
}

function Switch({ checked, onChange, label, disabled = false }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className="relative h-[18px] w-[31px] shrink-0 rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-400/60 disabled:cursor-not-allowed disabled:opacity-40"
      style={{ background: checked ? "rgb(var(--hudby-accent-rgb))" : "rgb(var(--hudby-surface-3-rgb))" }}>
      <span className="absolute top-[2px] h-[14px] w-[14px] rounded-full bg-white shadow-sm transition-all" style={{ left: checked ? "15px" : "2px" }} />
    </button>
  );
}

export default function SourceLibrary({
  compact = false,
  standalone = false,
  selection = {},
  onSelectionChange,
  onEnabledUrlsChange,
  onSourceContextChange,
  onSelectedSourcesChange,
}) {
  const location = useLocation();
  const [sources, setSources] = useState([]);
  const [legacyLinks, setLegacyLinks] = useState([]);
  const [codeProjects, setCodeProjects] = useState([]);
  const [codeContent, setCodeContent] = useState({});
  const [codeErrors, setCodeErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [loadingCode, setLoadingCode] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [page, setPage] = useState(0);
  const [tagEditorFor, setTagEditorFor] = useState(null);
  const [tagDraft, setTagDraft] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [addType, setAddType] = useState("link");
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [text, setText] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [sourceResult, linkResult, codeResult] = await Promise.all([
        supabase.from("user_sources").select("id,title,content,source_type,mime_type,source_url,storage_path,enabled,project_id,created_at,tags").order("created_at", { ascending: false }).limit(1000),
        base44.entities.LinkProject.filter({}, { sort: "-created_date", limit: 200 }).catch(() => ({ items: [] })),
        base44.functions.invoke("codeBuilder", { action: "list_projects", mode: "code", limit: 200 }).catch(() => ({ data: { projects: [] } })),
      ]);
      if (sourceResult.error) throw sourceResult.error;
      setSources(sourceResult.data || []);
      setLegacyLinks((linkResult.items || []).flatMap((project) =>
        (project.links || []).filter((link) => link.url).map((link) => ({
          id: "legacy-link:" + project.id + ":" + link.url,
          source_type: "link",
          title: link.title || link.label || (() => { try { return new URL(link.url).hostname; } catch { return link.url; } })(),
          source_url: link.url,
          detail: link.url,
          enabled: link.enabled !== false && project.enabled !== false,
          legacy_project_id: project.id,
          legacy_project_name: project.name || "Saved link",
        }))
      ));
      setCodeProjects((codeResult.data?.projects || []).filter((project) => project.mode === "code" && project.id));
    } catch (loadError) {
      setError(loadError?.message || "Could not load your sources.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const requestedId = new URLSearchParams(location.search).get("source");
    if (!requestedId || loading) return;
    const match = [...sources, ...legacyLinks].find((item) => item.id === requestedId);
    if (match) setSearch(match.title || "");
  }, [location.search, sources, legacyLinks, loading]);

  const savedCodeRefs = useMemo(() => new Set(sources.filter((item) => item.source_type === "code" && item.source_url).map((item) => item.source_url)), [sources]);

  const items = useMemo(() => {
    const saved = sources.map((source) => ({
      ...source,
      detail: sourceDetail(source),
      isSaved: true,
    }));
    const links = legacyLinks.filter((link) => !sources.some((source) => source.source_type === "link" && source.source_url === link.source_url));
    const code = codeProjects.filter((project) => !savedCodeRefs.has("code-project:" + project.id)).map((project) => ({
      id: "code:" + project.id,
      source_type: "code",
      title: project.title || "Untitled code project",
      detail: "Code project · " + (project.repo_full_name || (project.updated_date ? new Date(project.updated_date).toLocaleDateString() : "Workspace files")),
      project_id: project.id,
      repo_full_name: project.repo_full_name || "",
      created_at: project.updated_date || null,
      virtualCode: true,
      enabled: false,
      tags: [],
    }));
    return [...saved, ...links, ...code].sort((a, b) => {
      const aDate = a.created_at ? new Date(a.created_at).getTime() : 0;
      const bDate = b.created_at ? new Date(b.created_at).getTime() : 0;
      return bDate - aDate;
    });
  }, [sources, legacyLinks, codeProjects, savedCodeRefs]);

  const isEnabled = useCallback((source) => {
    if (standalone) return source.isSaved ? source.enabled !== false : source.enabled === true;
    if ((source.isSaved || source.legacy_project_id) && source.enabled === false) return false;
    if (Object.prototype.hasOwnProperty.call(selection.sources || {}, source.id)) return !!selection.sources[source.id];
    if (source.virtualCode) return !!selection.code?.[source.project_id];
    if (source.legacy_project_id) {
      const legacy = selection.links?.[source.legacy_project_id];
      return !!(legacy?.enabled && (legacy.items?.[source.source_url] ?? true));
    }
    if (source.project_id) {
      const legacy = selection.files?.[source.project_id];
      if (legacy?.enabled) return !!legacy.items?.[source.id];
    }
    return false;
  }, [standalone, selection]);

  const selectedItems = useMemo(() => items.filter((source) => !source.virtualCode || !!selection.code?.[source.project_id]).filter((source) => isEnabled(source)), [items, isEnabled, selection]);

  useEffect(() => {
    if (standalone) return;
    const urls = selectedItems.filter((item) => item.source_type === "link").map((item) => item.source_url).filter(Boolean);
    const blocks = [];
    let remaining = MAX_SOURCE_CHARS;
    for (const source of selectedItems) {
      if (source.source_type === "link" || remaining <= 0) continue;
      const content = String(source.content || codeContent[source.project_id]?.content || "").slice(0, remaining);
      if (content.trim()) {
        blocks.push("### " + source.title + " (" + TYPE_META[source.source_type]?.label + ")\n" + content);
        remaining -= content.length;
      }
    }
    onEnabledUrlsChange?.(urls);
    onSourceContextChange?.(blocks.length
      ? "The user selected these saved sources. Use the actual contents as primary reference material. Cite or name the source when useful; do not invent details.\n\n" + blocks.join("\n\n")
      : "");
    onSelectedSourcesChange?.(selectedItems.map((source) => ({
      id: source.id,
      title: source.title,
      source_type: source.source_type,
      detail: sourceDetail(source),
      source_url: source.source_url || null,
    })));
  }, [standalone, selectedItems, codeContent, onEnabledUrlsChange, onSourceContextChange, onSelectedSourcesChange]);

  const updateChatSelection = (source, enabled) => {
    if (source.virtualCode) {
      onSelectionChange?.({
        ...selection,
        sources: { ...(selection.sources || {}), [source.id]: enabled },
        code: { ...(selection.code || {}), [source.project_id]: enabled },
      });
    } else {
      onSelectionChange?.({ ...selection, sources: { ...(selection.sources || {}), [source.id]: enabled } });
    }
  };

  const loadCode = useCallback(async (source) => {
    if (codeContent[source.project_id]?.content) return codeContent[source.project_id].content;
    setLoadingCode(source.project_id);
    try {
      const full = await base44.entities.CodeProject.get(source.project_id);
      if (full.mode !== "code") throw new Error("This is not a Code-mode project.");
      const content = (Array.isArray(full.code_files) ? full.code_files : [])
        .filter((file) => file && typeof file.path === "string" && typeof file.content === "string")
        .map((file) => "--- " + file.path + " ---\n" + file.content).join("\n\n").slice(0, MAX_SOURCE_CHARS);
      if (!content.trim()) throw new Error("This Code project has no readable files yet.");
      setCodeContent((current) => ({ ...current, [source.project_id]: { title: full.title || source.title, content } }));
      return content;
    } finally {
      setLoadingCode((current) => current === source.project_id ? "" : current);
    }
  }, [codeContent]);

  useEffect(() => {
    if (standalone) return;
    const pending = items.filter((source) => source.virtualCode && isEnabled(source) && !codeContent[source.project_id]?.content && !codeErrors[source.project_id]);
    if (!pending.length) return;
    let cancelled = false;
    (async () => {
      for (const source of pending) {
        if (cancelled) break;
        try { await loadCode(source); }
        catch (loadError) { if (!cancelled) { const message = loadError?.message || "Could not read this Code source."; setCodeErrors((current) => ({ ...current, [source.project_id]: message })); setError(message); } }
      }
    })();
    return () => { cancelled = true; };
  }, [standalone, items, isEnabled, codeContent, codeErrors, loadCode]);

  const toggle = async (source, enabled) => {
    setError("");
    if (!standalone) {
      if (source.virtualCode && enabled) {
        setCodeErrors((current) => { const next = { ...current }; delete next[source.project_id]; return next; });
        try { await loadCode(source); } catch (loadError) {
          const message = loadError?.message || "Could not read this Code project.";
          setCodeErrors((current) => ({ ...current, [source.project_id]: message }));
          setError(message);
          return;
        }
      }
      updateChatSelection(source, enabled);
      return;
    }
    if (source.virtualCode) {
      try {
        const content = await loadCode(source);
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError || !authData?.user?.id) throw new Error("Sign in to save this Code source.");
        const { data, error: insertError } = await supabase.from("user_sources").insert({
          user_id: authData.user.id,
          title: source.title,
          content,
          source_type: "code",
          source_url: "code-project:" + source.project_id,
          enabled: true,
        }).select("id,title,content,source_type,source_url,enabled,created_at").single();
        if (insertError) throw insertError;
        setSources((current) => [data, ...current]);
        setPage(0);
      } catch (saveError) {
        setError(saveError?.message || "Could not save this Code source.");
      }
      return;
    }
    if (source.legacy_project_id) {
      const project = await base44.entities.LinkProject.get(source.legacy_project_id);
      const links = (project.links || []).map((link) => link.url === source.source_url ? { ...link, enabled } : link);
      await base44.entities.LinkProject.update(source.legacy_project_id, { links, enabled: true });
      setLegacyLinks((current) => current.map((item) => item.id === source.id ? { ...item, enabled } : item));
      return;
    }
    const { error: updateError } = await supabase.from("user_sources").update({ enabled }).eq("id", source.id);
    if (updateError) setError(updateError.message);
    else setSources((current) => current.map((item) => item.id === source.id ? { ...item, enabled } : item));
  };

  const remove = async (source) => {
    setError("");
    try {
      if (source.legacy_project_id) {
        const project = await base44.entities.LinkProject.get(source.legacy_project_id);
        await base44.entities.LinkProject.update(source.legacy_project_id, { links: (project.links || []).filter((link) => link.url !== source.source_url) });
        setLegacyLinks((current) => current.filter((item) => item.id !== source.id));
        return;
      }
      if (source.virtualCode) return;
      if (source.storage_path) await supabase.storage.from("chat-attachments").remove([source.storage_path]);
      const { error: deleteError } = await supabase.from("user_sources").delete().eq("id", source.id);
      if (deleteError) throw deleteError;
      setSources((current) => current.filter((item) => item.id !== source.id));
    } catch (deleteError) {
      setError(deleteError?.message || "Could not delete this source.");
    }
  };

  const saveSource = async () => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user?.id) throw new Error("Sign in to save sources.");
      if (addType === "link") {
        const normalized = /^https?:\/\//i.test(url.trim()) ? url.trim() : "https://" + url.trim();
        if (!normalized || normalized === "https://") throw new Error("Enter a valid link.");
        const parsed = new URL(normalized);
        if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Use an HTTP or HTTPS link.");
        const { data, error: insertError } = await supabase.from("user_sources").insert({
          user_id: authData.user.id,
          title: title.trim() || parsed.hostname,
          content: "",
          source_type: "link",
          source_url: normalized,
          enabled: true,
        }).select("id,title,content,source_type,source_url,enabled,created_at").single();
        if (insertError) throw insertError;
        setSources((current) => [data, ...current]);
      } else if (addType === "text") {
        if (!text.trim()) throw new Error("Add some text first.");
        const { data, error: insertError } = await supabase.from("user_sources").insert({
          user_id: authData.user.id,
          title: title.trim() || "Pasted text",
          content: text.trim().slice(0, MAX_SOURCE_CHARS),
          source_type: "text",
          enabled: true,
        }).select("id,title,content,source_type,enabled,created_at").single();
        if (insertError) throw insertError;
        setSources((current) => [data, ...current]);
      }
      setTitle(""); setUrl(""); setText(""); setShowAdd(false);
    } catch (saveError) {
      setError(saveError?.message || "Could not save this source.");
    } finally {
      setBusy(false);
    }
  };

  const uploadFiles = async (fileList) => {
    const files = Array.from(fileList || []);
    if (!files.length || busy) return;
    setBusy(true);
    setError("");
    try {
      const { data: authData, error: authError } = await supabase.auth.getUser();
      if (authError || !authData?.user?.id) throw new Error("Sign in to upload sources.");
      const additions = [];
      for (const file of files) {
        if (file.size > MAX_FILE_BYTES) throw new Error(file.name + " exceeds the 20 MB file limit.");
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 120) || "source";
        const path = authData.user.id + "/" + crypto.randomUUID() + "-" + safeName;
        const { error: uploadError } = await supabase.storage.from("chat-attachments").upload(path, file, { contentType: file.type || "application/octet-stream", upsert: false });
        if (uploadError) throw uploadError;
        let content = "";
        if (file.type.startsWith("text/") || /\.(txt|md|markdown|csv|json|ya?ml|xml|html|log|toml)$/i.test(file.name)) {
          try { content = (await file.text()).slice(0, MAX_SOURCE_CHARS); } catch {}
        }
        const { data, error: insertError } = await supabase.from("user_sources").insert({
          user_id: authData.user.id,
          title: file.name,
          content,
          source_type: "file",
          mime_type: file.type || "application/octet-stream",
          storage_path: path,
          enabled: true,
        }).select("id,title,content,source_type,mime_type,storage_path,enabled,created_at").single();
        if (insertError) {
          await supabase.storage.from("chat-attachments").remove([path]);
          throw insertError;
        }
        additions.push(data);
      }
      setSources((current) => [...additions, ...current]);
      setPage(0);
      setShowAdd(false);
    } catch (uploadError) {
      setError(uploadError?.message || "Could not upload files.");
    } finally {
      setBusy(false);
    }
  };

  const availableTags = [...new Map(items.flatMap((source) => (source.tags || []).map((tag) => [tag.name.toLowerCase(), tag])).filter(([name]) => !!name)).values()];
  const filteredItems = items.filter((source) => {
    const haystack = [source.title, source.source_type, sourceDetail(source)].join(" ").toLowerCase();
    const typeMatch = typeFilter === "all" || source.source_type === typeFilter;
    const tagMatch = tagFilter === "all" || (source.tags || []).some((tag) => tag.name === tagFilter);
    return haystack.includes(search.toLowerCase()) && typeMatch && tagMatch;
  });
  const pageCount = Math.max(1, Math.ceil(filteredItems.length / PAGE_SIZE));
  const visibleItems = filteredItems.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  useEffect(() => { setPage((current) => Math.min(current, pageCount - 1)); }, [pageCount]);

  const addTag = async (source) => {
    const name = tagDraft.trim().slice(0, 28);
    if (!name || !source.isSaved) return;
    const tags = source.tags || [];
    if (tags.some((tag) => tag.name.toLowerCase() === name.toLowerCase())) {
      setTagDraft("");
      setTagEditorFor(null);
      return;
    }
    const color = TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)];
    const nextTags = [...tags, { id: crypto.randomUUID(), name, color }];
    const { error: updateError } = await supabase.from("user_sources").update({ tags: nextTags }).eq("id", source.id);
    if (updateError) { setError(updateError.message); return; }
    setSources((current) => current.map((item) => item.id === source.id ? { ...item, tags: nextTags } : item));
    setTagDraft("");
    setTagEditorFor(null);
  };

  const renderSource = (source) => {
    const Icon = source.source_type === "code" ? Github : TYPE_META[source.source_type]?.icon || FileText;
    const checked = isEnabled(source);
    const meta = TYPE_META[source.source_type]?.label || "Source";
    return (
      <div key={source.id} className="border-b px-2.5 py-2.5 last:border-b-0 hudby-border transition-colors duration-150 hover:bg-[rgba(var(--hudby-accent-rgb),0.1)] hover:shadow-[inset_2px_0_0_rgba(var(--hudby-accent-rgb),0.55)]">
        <div className="group flex min-w-0 items-center gap-2.5">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hudby-surface-2 hudby-muted"><Icon size={15} /></span>
          <div className="min-w-0 flex-1">
            <div className="flex min-w-0 items-center gap-2">
              <span className="hudby-text truncate text-[12px] font-medium" title={source.title}>{source.title || "Untitled source"}</span>
              <span className="shrink-0 rounded-md border px-1.5 py-0.5 text-[9px] hudby-border hudby-muted">{meta}</span>
            </div>
            <div className="hudby-muted mt-0.5 truncate text-[10px]" title={sourceDetail(source)}>{sourceDetail(source)}</div>
          </div>
          {source.source_type === "link" && source.source_url && <a href={source.source_url} target="_blank" rel="noreferrer" aria-label={"Open " + source.title} className="hudby-muted flex h-7 w-7 shrink-0 items-center justify-center rounded-md hover:hudby-text"><ExternalLink size={13} /></a>}
          {!source.virtualCode && <Switch checked={checked} onChange={(enabled) => toggle(source, enabled)} disabled={!standalone && source.enabled === false} label={(checked ? "Disable " : "Enable ") + source.title} />}
          {source.virtualCode && !standalone && <Switch checked={checked} onChange={(enabled) => toggle(source, enabled)} label={"Use " + source.title} />}
          {source.virtualCode && standalone && <button type="button" onClick={() => toggle(source, true)} disabled={!!loadingCode || busy} className="hudby-muted flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-[10px] hover:hudby-text disabled:opacity-50">{loadingCode === source.project_id ? <Loader2 size={12} className="animate-spin" /> : <Plus size={12} />} Save</button>}
          {!source.virtualCode && <button type="button" onClick={() => remove(source)} aria-label={"Delete " + source.title} title="Delete source" className="hudby-muted flex h-7 w-7 shrink-0 items-center justify-center rounded-md opacity-70 hover:text-[rgb(var(--hudby-danger-rgb))] group-hover:opacity-100"><Trash2 size={13} /></button>}
        </div>
        {source.isSaved && (
          <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-10">
            {(source.tags || []).map((tag) => <span key={tag.id || tag.name} className="rounded-md px-1.5 py-0.5 text-[9px] font-medium" style={{ color: tag.color, background: tag.color + "18", border: "1px solid " + tag.color + "35" }}>{tag.name}</span>)}
            {tagEditorFor === source.id ? (
              <form className="flex items-center gap-1" onSubmit={(event) => { event.preventDefault(); addTag(source); }}>
                <input autoFocus value={tagDraft} onChange={(event) => setTagDraft(event.target.value)} maxLength={28} placeholder="Tag name" className="hudby-border hudby-surface hudby-text w-24 rounded-md border px-2 py-1 text-[9.5px] outline-none" />
                <button type="submit" disabled={!tagDraft.trim()} className="hudby-glass-btn rounded-md px-2 py-1 text-[9px] disabled:opacity-40">Add</button>
                <button type="button" onClick={() => { setTagEditorFor(null); setTagDraft(""); }} aria-label="Cancel tag" className="hudby-muted p-1"><X size={11} /></button>
              </form>
            ) : <button type="button" onClick={() => { setTagEditorFor(source.id); setTagDraft(""); }} className="hudby-muted inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] hover:hudby-text"><Tag size={10} /> Add tag</button>}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="w-full">
      {!standalone ? (
        <div className="flex items-center justify-between gap-2 border-b px-3 py-2.5 hudby-border">
          <div className="min-w-0"><div className="hudby-text-bright text-[12px] font-semibold">Sources</div><div className="hudby-muted text-[10px]">{selectedItems.length} selected for this chat</div></div>
          {!showAdd && <button type="button" onClick={() => setShowAdd(true)} className="hudby-muted flex h-7 items-center gap-1 rounded-md px-2 text-[10px] hover:hudby-text"><Plus size={12} /> Add source</button>}
        </div>
      ) : (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div><h3 className="hudby-text-bright text-[15px] font-semibold tracking-tight">All sources</h3><p className="hudby-muted mt-1 text-[11px]">Save links, files, text and Code projects in one searchable library.</p></div>
          {!showAdd && <button type="button" onClick={() => setShowAdd(true)} className="hudby-glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px]"><Plus size={13} /> Add source</button>}
        </div>
      )}
      <AnimatePresence mode="wait" initial={false}>
        {showAdd ? (
          <motion.div key="add-source" initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.16 }} className="p-3">
            <div className="mb-3 flex items-center justify-between">
              <button type="button" onClick={() => setShowAdd(false)} className="hudby-muted inline-flex items-center gap-1.5 text-[11px] hover:hudby-text"><ArrowLeft size={13} /> Back to sources</button>
              <span className="hudby-text-bright text-[12px] font-semibold">Add source</span>
              <button type="button" onClick={() => setShowAdd(false)} aria-label="Close add source" className="hudby-muted"><X size={13} /></button>
            </div>
            <div className="mb-3 flex gap-1 rounded-lg border p-1 hudby-border hudby-surface-2">
              {["link", "file", "text"].map((type) => <button key={type} type="button" onClick={() => setAddType(type)} className={"flex flex-1 items-center justify-center gap-1.5 rounded-md px-2 py-2 text-[10.5px] transition-colors " + (addType === type ? "hudby-text-bright bg-[rgb(var(--hudby-surface-3-rgb))]" : "hudby-muted")}>{type === "link" ? <LinkIcon size={12} /> : type === "file" ? <Upload size={12} /> : <FileText size={12} />}{TYPE_META[type].label}</button>)}
            </div>
            {addType === "link" && <div className="space-y-2"><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Name (optional)" className="hudby-border hudby-surface hudby-text w-full rounded-lg border px-3 py-2 text-[11px] outline-none" /><input value={url} onChange={(event) => setUrl(event.target.value)} onKeyDown={(event) => event.key === "Enter" && saveSource()} placeholder="https://example.com/docs" className="hudby-border hudby-surface hudby-text w-full rounded-lg border px-3 py-2 text-[11px] outline-none" /><button type="button" onClick={saveSource} disabled={busy || !url.trim()} className="hudby-glass-btn rounded-lg px-3 py-1.5 text-[10.5px] disabled:opacity-40">{busy ? "Saving…" : "Save link"}</button></div>}
            {addType === "text" && <div className="space-y-2"><input value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Name (optional)" className="hudby-border hudby-surface hudby-text w-full rounded-lg border px-3 py-2 text-[11px] outline-none" /><textarea value={text} onChange={(event) => setText(event.target.value)} rows={6} placeholder="Paste text, notes or documentation…" className="hudby-border hudby-surface hudby-text w-full resize-y rounded-lg border px-3 py-2 text-[11px] outline-none" /><button type="button" onClick={saveSource} disabled={busy || !text.trim()} className="hudby-glass-btn rounded-lg px-3 py-1.5 text-[10.5px] disabled:opacity-40">{busy ? "Saving…" : "Save text"}</button></div>}
            {addType === "file" && <label className="hudby-border hudby-surface flex cursor-pointer flex-col items-center justify-center gap-2 rounded-lg border border-dashed px-3 py-8 text-[11px] hudby-muted hover:hudby-text"><Upload size={18} /> Choose files or drop them here<input type="file" multiple accept={ACCEPT} disabled={busy} className="hidden" onChange={(event) => { uploadFiles(event.target.files); event.target.value = ""; }} /></label>}
            {error && <p className="mt-3 text-[10.5px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{error}</p>}
          </motion.div>
        ) : (
          <motion.div key="source-list" initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 10 }} transition={{ duration: 0.16 }}>
            <div className={"flex items-center gap-2 border-b px-3 py-2 hudby-border " + (standalone ? "mb-3 rounded-lg border hudby-surface-2" : "")}>
              <Search size={13} className="hudby-muted shrink-0" />
              <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(0); }} placeholder="Search sources…" aria-label="Search sources" className="hudby-search-input hudby-text min-w-0 flex-1 bg-transparent text-[11.5px] outline-none placeholder:text-[rgb(var(--hudby-muted-rgb)/.7)]" />
              {search && <button type="button" onClick={() => { setSearch(""); setPage(0); }} aria-label="Clear search" className="hudby-muted"><X size={12} /></button>}
              {!standalone && <kbd className="hudby-search-shortcut">⌘ K</kbd>}
            </div>
            <div className="flex items-center gap-1 overflow-x-auto border-b px-2 py-2 hudby-border [scrollbar-width:none]">
              {["all", "link", "file", "text", "code"].map((type) => <button key={type} type="button" onClick={() => { setTypeFilter(type); setPage(0); }} className={"shrink-0 rounded-md px-2.5 py-1.5 text-[10px] font-medium transition-colors " + (typeFilter === type ? "hudby-text-bright bg-[rgb(var(--hudby-surface-3-rgb))]" : "hudby-muted hover:hudby-text")}>{type === "all" ? "All" : type === "file" ? "Files" : type === "link" ? "Links" : TYPE_META[type].label}</button>)}
            </div>
            {availableTags.length > 0 && <div className="flex items-center gap-1.5 overflow-x-auto border-b px-2 py-2 hudby-border [scrollbar-width:none]"><span className="hudby-muted shrink-0 text-[9px]">Tags</span><button type="button" onClick={() => { setTagFilter("all"); setPage(0); }} className={"rounded-md px-2 py-1 text-[9px] " + (tagFilter === "all" ? "hudby-text-bright bg-[rgb(var(--hudby-surface-3-rgb))]" : "hudby-muted")}>All</button>{availableTags.map((tag) => <button key={tag.id || tag.name} type="button" onClick={() => { setTagFilter(tag.name); setPage(0); }} className="shrink-0 rounded-md px-2 py-1 text-[9px]" style={{ color: tag.color, background: tag.color + "18", border: "1px solid " + tag.color + "35" }}>{tag.name}</button>)}</div>}
            {error && <div className="border-b px-3 py-2 text-[10.5px] hudby-border" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{error}</div>}
            {loading ? <div className="flex items-center justify-center gap-2 py-8 hudby-muted"><Loader2 size={14} className="animate-spin" /><span className="text-[11px]">Loading sources…</span></div> : filteredItems.length ? (
              <div className={"hudby-scroll overflow-y-auto " + (compact ? "max-h-[430px]" : standalone ? "max-h-[min(62vh,720px)] rounded-lg border hudby-border" : "max-h-[430px]")}>{visibleItems.map(renderSource)}</div>
            ) : <div className="flex flex-col items-center justify-center px-4 py-9 text-center"><span className="mb-2 flex h-9 w-9 items-center justify-center rounded-xl hudby-surface-2 hudby-muted"><FileText size={16} /></span><p className="hudby-text text-[12px] font-medium">{search || typeFilter !== "all" || tagFilter !== "all" ? "No matching sources" : "No sources yet"}</p><p className="hudby-muted mt-1 max-w-[240px] text-[10.5px]">{search || typeFilter !== "all" || tagFilter !== "all" ? "Try another filter." : "Add a link, upload a file or paste text."}</p><button type="button" onClick={() => setShowAdd(true)} className="hudby-muted mt-2 inline-flex items-center gap-1 text-[10.5px] hover:hudby-text"><Plus size={12} /> Add source</button></div>}
            {!loading && filteredItems.length > PAGE_SIZE && <div className="flex items-center justify-between border-t px-3 py-2 hudby-border"><span className="hudby-muted text-[9.5px]">{page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, filteredItems.length)} of {filteredItems.length}</span><div className="flex items-center gap-1"><button type="button" onClick={() => setPage((value) => Math.max(0, value - 1))} disabled={page === 0} className="hudby-muted flex h-7 items-center gap-1 rounded-md px-2 text-[10px] disabled:opacity-30"><ChevronLeft size={12} /> Previous</button><span className="hudby-muted px-1 text-[9px]">{page + 1}/{pageCount}</span><button type="button" onClick={() => setPage((value) => Math.min(pageCount - 1, value + 1))} disabled={page >= pageCount - 1} className="hudby-muted flex h-7 items-center gap-1 rounded-md px-2 text-[10px] disabled:opacity-30">Next <ChevronRight size={12} /></button></div></div>}
          </motion.div>
        )}
      </AnimatePresence>
      {standalone && codeProjects.length > 0 && !search && !showAdd && <p className="hudby-muted mt-3 text-[10px]">Unsaved Code projects appear as Code items with a Save action. Saving creates a reusable snapshot; it does not change the original project.</p>}
    </div>
  );
}
