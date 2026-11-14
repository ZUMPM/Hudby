import { useEffect, useState } from "react";
import { FileText, Trash2, Loader2, Check, Plus, Upload, Code2, Link as LinkIcon, ChevronLeft, ChevronRight, Search, ExternalLink } from "lucide-react";
import { base44 } from "@/api/base44Client";
import LanguagePicker from "@/components/apikeys/LanguagePicker";
import { ChatModelPicker } from "@/components/hudby/ChatComposer";
import { supabase } from "@/lib/supabaseClient";

const makeId = () => (globalThis.crypto?.randomUUID?.() || `source-${Date.now()}-${Math.random().toString(36).slice(2)}`);

export default function BotKnowledgeSection({ docs = [], onUpdate, knowledgeLinks, onLinksChange, language, onLanguageChange, modelId = "", modelOptions = [], onModelChange }) {
  const [tab, setTab] = useState("links");
  const [sourceSearch, setSourceSearch] = useState("");
  const [sourcePage, setSourcePage] = useState(0);
  const [codePage, setCodePage] = useState(0);
  const [textTitle, setTextTitle] = useState("");
  const [linkTitle, setLinkTitle] = useState("");
  const [linkUrl, setLinkUrl] = useState("");
  const [textContent, setTextContent] = useState("");
  const [codeProjects, setCodeProjects] = useState([]);
  const [loadingCode, setLoadingCode] = useState(false);
  const [addingCode, setAddingCode] = useState(null);
  const [savedSources, setSavedSources] = useState([]);
  const [loadingSavedSources, setLoadingSavedSources] = useState(false);


  useEffect(() => {
    if (tab !== "code" || codeProjects.length) return;
    let cancelled = false;
    setLoadingCode(true);
    base44.functions.invoke("codeBuilder", { action: "list_projects", mode: "code" })
      .then((res) => {
        if (!cancelled) setCodeProjects((res.data?.projects || []).filter((project) => project.mode === "code"));
      })
      .catch(() => { if (!cancelled) setCodeProjects([]); })
      .finally(() => { if (!cancelled) setLoadingCode(false); });
    return () => { cancelled = true; };
  }, [tab, codeProjects.length]);

  useEffect(() => {
    let cancelled = false;
    setLoadingSavedSources(true);
    Promise.all([
      supabase.from("user_sources").select("id,title,content,source_type,mime_type,source_url,storage_path,tags,enabled").order("created_at", { ascending: false }).limit(1000),
      base44.entities.LinkProject.filter({}, { sort: "-created_date", limit: 200 }).catch(() => ({ items: [] })),
    ])
      .then(([sourceResult, linkPage]) => {
        if (cancelled) return;
        const saved = sourceResult.error ? [] : (sourceResult.data || []);
        const legacyLinks = (linkPage.items || []).flatMap((project) =>
          (project.links || []).filter((link) => typeof link?.url === "string" && /^https?:\/\//i.test(link.url)).map((link) => ({
            id: "legacy-link:" + project.id + ":" + link.url,
            title: link.title || link.label || (() => { try { return new URL(link.url).hostname; } catch { return link.url; } })(),
            content: "",
            source_type: "link",
            source_url: link.url,
            enabled: link.enabled !== false && project.enabled !== false,
            legacy_project_id: project.id,
          }))
        );
        const uniqueLegacyLinks = legacyLinks.filter((link) => !saved.some((source) => source.source_type === "link" && source.source_url === link.source_url));
        setSavedSources([...saved, ...uniqueLegacyLinks]);
      })
      .catch(() => { if (!cancelled) setSavedSources([]); })
      .finally(() => { if (!cancelled) setLoadingSavedSources(false); });
    return () => { cancelled = true; };
  }, []);

  const addSavedSource = (source) => {
    if (!source) return;
    if (source.source_type === "link") {
      const url = source.source_url;
      if (!url || (knowledgeLinks || []).includes(url)) return;
      onLinksChange?.([...(knowledgeLinks || []), url]);
      return;
    }
    if (!source.content?.trim() || docs.some((doc) => doc.source_id === source.id)) return;
    onUpdate?.([...docs, {
      id: makeId(),
      source_id: source.id,
      title: source.title || "Saved source",
      name: source.title || "Saved source",
      content: source.content,
      status: "ready",
      source_type: source.source_type || "text",
      mime_type: source.mime_type || "",
    }]);
  };

  const saveToLibrary = async (source) => {
    try {
      const { data: authData } = await supabase.auth.getUser();
      if (!authData?.user?.id) return;
      const { data, error } = await supabase.from("user_sources").insert({
        user_id: authData.user.id,
        title: source.title,
        content: source.content || "",
        source_type: source.source_type || "text",
        source_url: source.source_url || null,
        mime_type: source.mime_type || null,
        enabled: true,
      }).select("id,title,content,source_type,mime_type,source_url,tags,enabled").single();
      if (error) throw error;
      if (data) setSavedSources((current) => [data, ...current]);
    } catch { /* the bot's own saved knowledge remains available */ }
  };

  const addLinkSource = async () => {
    const raw = linkUrl.trim();
    if (!raw) return;
    try {
      const normalized = /^https?:\/\//i.test(raw) ? raw : "https://" + raw;
      const parsed = new URL(normalized);
      if (!["http:", "https:"].includes(parsed.protocol)) throw new Error("Use an HTTP or HTTPS link.");
      if ((knowledgeLinks || []).includes(normalized)) return;
      onLinksChange?.([...(knowledgeLinks || []), normalized]);
      await saveToLibrary({ title: linkTitle.trim() || parsed.hostname, source_url: normalized, content: "", source_type: "link" });
      setLinkTitle("");
      setLinkUrl("");
    } catch (error) {
      console.error("Could not add bot knowledge link", error);
    }
  };

  const savedLinkSources = savedSources.filter((source) => source.source_type === "link" && source.source_url);
  const availableCodeProjects = codeProjects.filter((project) => !savedSources.some((source) => source.source_url === "code-project:" + project.id));
  const codePageCount = Math.max(1, Math.ceil(availableCodeProjects.length / 15));
  const visibleCodeProjects = availableCodeProjects.slice(codePage * 15, (codePage + 1) * 15);

  const removeDoc = (idx) => onUpdate?.(docs.filter((_, i) => i !== idx));

  const addTextSource = async () => {
    const content = textContent.trim();
    if (!content) return;
    const sourceTitle = textTitle.trim() || "Pasted text";
    onUpdate?.([...docs, {
      id: makeId(),
      title: sourceTitle,
      name: sourceTitle,
      content,
      status: "ready",
      source_type: "text",
    }]);
    await saveToLibrary({ title: sourceTitle, content, source_type: "text" });
    setTextTitle("");
    setTextContent("");
  };

  const addFiles = async (event) => {
    const files = Array.from(event.target.files || []);
    const additions = [];
    for (const file of files) {
      try {
        const content = await file.text();
        additions.push({
          id: makeId(),
          title: file.name,
          name: file.name,
          content,
          status: "ready",
          source_type: "file",
          mime_type: file.type || "text/plain",
        });
        await saveToLibrary({ title: file.name, content, source_type: "file", mime_type: file.type || "text/plain" });
      } catch (error) {
        additions.push({
          id: makeId(),
          title: file.name,
          name: file.name,
          content: "",
          status: "error",
          error: error?.message || "Could not read this file",
          source_type: "file",
        });
      }
    }
    if (additions.length) onUpdate?.([...docs, ...additions]);
    event.target.value = "";
  };

  const addCodeProject = async (project) => {
    if (addingCode) return;
    setAddingCode(project.id);
    try {
      const full = await base44.entities.CodeProject.get(project.id);
      if (full.mode !== "code") return;
      const files = Array.isArray(full.code_files) ? full.code_files : [];
      const content = files.map((file) => `--- ${file.path} ---\n${file.content || ""}`).join("\n\n");
      if (!content.trim()) return;
      const sourceTitle = full.title || project.title || "Code project";
      onUpdate?.([...docs, {
        id: makeId(),
        title: sourceTitle,
        name: sourceTitle,
        content,
        status: "ready",
        source_type: "code",
        project_id: full.id,
      }]);
      await saveToLibrary({ title: sourceTitle, content, source_type: "code", source_url: "code-project:" + full.id });
    } catch {
      // Keep the picker usable if a project cannot be read.
    } finally {
      setAddingCode(null);
    }
  };

  const tabs = [
    { id: "links", label: "Links", icon: LinkIcon },
    { id: "files", label: "Files & Text", icon: FileText },
    { id: "code", label: "Code", icon: Code2 },
  ];

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2"><p className="hudby-muted text-[10.5px]">Knowledge sources and response preferences</p><span className="hudby-muted text-[10px]">{docs.length + (knowledgeLinks || []).length} selected</span></div>

      {docs.length > 0 && (
        <div className="space-y-2">
          {docs.map((doc, i) => (
            <div key={doc.id || i} className="hudby-border hudby-surface-2 flex items-center gap-2 rounded-lg border p-2.5">
              <FileText size={14} className="hudby-muted shrink-0" />
              <div className="min-w-0 flex-1">
                <div className="hudby-text-bright truncate text-[12.5px] font-medium">{doc.title || doc.name || "Knowledge source"}</div>
                <div className="hudby-muted text-[10.5px]">
                  {doc.status === "processing" ? (
                    <span className="flex items-center gap-0.5"><Loader2 size={10} className="animate-spin" /> Processing...</span>
                  ) : doc.status === "error" ? (
                    <span style={{ color: "rgb(var(--hudby-danger-rgb))" }}>Error: {doc.error || "Failed"}</span>
                  ) : (
                    <span className="flex items-center gap-0.5" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                      <Check size={10} /> {doc.content ? doc.content.length.toLocaleString() + " chars" : "Available"}
                    </span>
                  )}
                </div>
              </div>
              <button onClick={() => removeDoc(i)} className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-6 w-6 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-danger-rgb),0.08)]" aria-label="Remove source">
                <Trash2 size={12} />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="grid grid-cols-3 gap-1 rounded-lg border p-0.5 hudby-border hudby-surface-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button key={id} type="button" onClick={() => setTab(id)}
            className={`flex items-center justify-center gap-1.5 rounded-md px-2 py-1.5 text-[10.5px] font-medium transition-colors ${tab === id ? "hudby-text-bright" : "hudby-muted"}`}
            style={tab === id ? { background: "rgba(var(--hudby-accent-rgb),0.12)" } : {}}>
            <Icon size={13} />{label}
          </button>
        ))}
      </div>

      {tab === "links" && (
        <div className="space-y-2">
          <div className="space-y-1.5">
            <input value={linkTitle} onChange={(event) => setLinkTitle(event.target.value)} placeholder="Name (optional)" className="hudby-border hudby-surface-2 hudby-text w-full rounded-lg border px-3 py-2 text-[12px] outline-none" />
            <div className="flex gap-2">
              <input value={linkUrl} onChange={(event) => setLinkUrl(event.target.value)} onKeyDown={(event) => event.key === "Enter" && addLinkSource()} placeholder="https://example.com/docs" className="hudby-border hudby-surface-2 hudby-text min-w-0 flex-1 rounded-lg border px-3 py-2 text-[12px] outline-none" />
              <button type="button" onClick={addLinkSource} disabled={!linkUrl.trim()} className="hudby-glass-btn flex items-center gap-1 rounded-lg px-3 py-2 text-[11px] disabled:opacity-40"><Plus size={12} /> Add</button>
            </div>
          </div>
          {(knowledgeLinks || []).length > 0 ? (
            <div className="hudby-scroll max-h-48 space-y-1 overflow-y-auto">
              {(knowledgeLinks || []).map((url) => <div key={url} className="hudby-border hudby-surface-2 flex items-center gap-2 rounded-lg border px-2.5 py-2"><LinkIcon size={12} className="hudby-muted shrink-0" /><span className="hudby-text min-w-0 flex-1 truncate text-[11px]" title={url}>{url}</span><a href={url} target="_blank" rel="noreferrer" className="hudby-muted p-1"><ExternalLink size={11} /></a><button type="button" onClick={() => onLinksChange?.((knowledgeLinks || []).filter((item) => item !== url))} className="hudby-muted p-1 hover:text-[rgb(var(--hudby-danger-rgb))]" aria-label="Remove link"><Trash2 size={11} /></button></div>)}
            </div>
          ) : <p className="hudby-muted rounded-lg border hudby-border px-3 py-4 text-center text-[11px]">No documentation links added yet.</p>}
          <div className="space-y-2 border-t pt-3 hudby-border">
            <div className="flex items-center justify-between">
              <span className="hudby-text-bright text-[11.5px] font-semibold">Saved Links</span>
              <span className="hudby-muted text-[10px]">{savedLinkSources.length} available</span>
            </div>
            {loadingSavedSources ? (
              <div className="flex justify-center py-3"><Loader2 size={13} className="animate-spin hudby-muted" /></div>
            ) : savedLinkSources.length === 0 ? (
              <p className="hudby-muted py-2 text-center text-[10.5px]">No saved links yet. Add a link above or save one in Sources.</p>
            ) : (
              <div className="hudby-scroll max-h-48 space-y-1 overflow-y-auto">
                {savedLinkSources.map((source) => {
                  const added = (knowledgeLinks || []).includes(source.source_url);
                  return (
                    <div key={source.id} className="hudby-border hudby-surface-2 flex items-center gap-2 rounded-lg border px-2.5 py-2">
                      <LinkIcon size={12} className="hudby-muted shrink-0" />
                      <span className="hudby-text min-w-0 flex-1 truncate text-[11px]" title={source.source_url}>{source.title || source.source_url}</span>
                      <button type="button" onClick={() => addSavedSource(source)} disabled={added}
                        className="hudby-glass-btn flex items-center gap-1 rounded-md px-2 py-1 text-[10px] disabled:opacity-40">
                        {added ? <Check size={10} /> : <Plus size={10} />}{added ? "Added" : "Add"}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <p className="hudby-muted text-[10.5px]">Links are saved to your unified Sources library and fetched when someone chats with this bot.</p>
        </div>
      )}

      {tab === "files" && (
        <div className="space-y-2">
          <div className="flex gap-2">
            <input value={textTitle} onChange={(e) => setTextTitle(e.target.value)} placeholder="Source title (optional)"
              className="hudby-border hudby-surface-2 hudby-text min-w-0 flex-1 rounded-lg border px-3 py-2 text-[12px] outline-none" />
            <label className="hudby-glass-btn flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-2 text-[12px]">
              <Upload size={13} /> Upload files
              <input type="file" multiple accept=".txt,.md,.markdown,.csv,.json,.yaml,.yml,.xml,.html,.log,.toml,text/*,application/json" onChange={addFiles} className="hidden" />
            </label>
          </div>
          <textarea value={textContent} onChange={(e) => setTextContent(e.target.value)}
            placeholder="Paste documentation, notes, instructions, or other reference text…"
            rows={5} className="hudby-border hudby-surface-2 hudby-text w-full resize-y rounded-lg border px-3 py-2.5 text-[12px] leading-relaxed outline-none" />
          <button type="button" onClick={addTextSource} disabled={!textContent.trim()}
            className="hudby-glass-btn flex w-full items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-[12px] disabled:opacity-40">
            <Plus size={13} /> Add text source
          </button>
          <div className="space-y-2 border-t pt-3 hudby-border">
            <div className="flex items-center justify-between">
              <span className="hudby-text-bright text-[11.5px] font-semibold">Saved Sources</span>
              <span className="hudby-muted text-[10px]">{savedSources.length} available</span>
            </div>
            <div className="hudby-popup-search rounded-lg border hudby-border">
              <Search size={12} />
              <input value={sourceSearch} onChange={(event) => { setSourceSearch(event.target.value); setSourcePage(0); }} placeholder="Search saved sources…" className="hudby-search-input" />
            </div>
            {loadingSavedSources ? (
              <div className="flex justify-center py-3"><Loader2 size={13} className="animate-spin hudby-muted" /></div>
            ) : (() => {
              const matches = savedSources.filter((source) => [source.title, source.source_type, source.source_url].join(" ").toLowerCase().includes(sourceSearch.toLowerCase()));
              const pages = Math.max(1, Math.ceil(matches.length / 15));
              const visible = matches.slice(sourcePage * 15, (sourcePage + 1) * 15);
              return matches.length === 0 ? (
                <p className="hudby-muted py-2 text-center text-[10.5px]">No matching saved sources yet. Add them in the Sources picker.</p>
              ) : (
                <>
                  <div className="hudby-scroll max-h-52 space-y-1 overflow-y-auto">
                    {visible.map((source) => {
                      const isLink = source.source_type === "link";
                      const added = isLink ? (knowledgeLinks || []).includes(source.source_url) : docs.some((doc) => doc.source_id === source.id);
                      const canAdd = isLink ? !!source.source_url : !!source.content?.trim();
                      const Icon = source.source_type === "code" ? Code2 : isLink ? LinkIcon : FileText;
                      return (
                        <div key={source.id} className="hudby-border hudby-surface-2 flex items-center gap-2 rounded-lg border px-2.5 py-2">
                          <Icon size={12} className="hudby-muted shrink-0" />
                          <span className="hudby-text min-w-0 flex-1 truncate text-[11px]" title={source.title}>{source.title}</span>
                          <span className="hudby-muted text-[9px]">{source.source_type}</span>
                          <button type="button" onClick={() => addSavedSource(source)} disabled={added || !canAdd}
                            className="hudby-glass-btn flex items-center gap-1 rounded-md px-2 py-1 text-[10px] disabled:opacity-40">
                            {added ? <Check size={10} /> : <Plus size={10} />}{added ? "Added" : "Add"}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                  {matches.length > 15 && <div className="flex items-center justify-between border-t pt-1.5 hudby-border"><span className="hudby-muted text-[9px]">{sourcePage * 15 + 1}–{Math.min((sourcePage + 1) * 15, matches.length)} of {matches.length}</span><div className="flex items-center gap-1"><button type="button" onClick={() => setSourcePage((p) => Math.max(0, p - 1))} disabled={sourcePage === 0} className="hudby-muted flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30"><ChevronLeft size={11} /> Prev</button><span className="hudby-muted text-[9px]">{sourcePage + 1}/{pages}</span><button type="button" onClick={() => setSourcePage((p) => Math.min(pages - 1, p + 1))} disabled={sourcePage >= pages - 1} className="hudby-muted flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30">Next <ChevronRight size={11} /></button></div></div>}
                </>
              );
            })()}
          </div>
          <p className="hudby-muted text-[10.5px]">Text-based files are read into the bot's knowledge. Images and scanned PDFs are not extracted yet.</p>
        </div>
      )}

      {tab === "code" && (
        <div className="space-y-2">
          <p className="hudby-muted text-[10.5px]">Add the actual source files from one of your Code projects to this bot's knowledge.</p>
          {loadingCode ? (
            <div className="flex justify-center py-5"><Loader2 size={15} className="animate-spin hudby-muted" /></div>
          ) : availableCodeProjects.length === 0 ? (
            <p className="hudby-muted rounded-lg border hudby-border px-3 py-4 text-center text-[11.5px]">No Code projects found.</p>
          ) : (
            <div className="hudby-scroll max-h-48 space-y-1 overflow-y-auto">
              {visibleCodeProjects.map((project) => (
                <div key={project.id} className="hudby-border hudby-surface-2 flex items-center gap-2 rounded-lg border px-3 py-2">
                  <Code2 size={13} className="hudby-muted shrink-0" />
                  <span className="hudby-text min-w-0 flex-1 truncate text-[12px]">{project.title || "Untitled code project"}</span>
                  <button type="button" onClick={() => addCodeProject(project)} disabled={!!addingCode || docs.some((doc) => doc.project_id === project.id)}
                    className="hudby-glass-btn flex items-center gap-1 rounded-md px-2 py-1 text-[11px] disabled:opacity-40">
                    {addingCode === project.id ? <Loader2 size={11} className="animate-spin" /> : <Plus size={11} />} Add
                  </button>
                </div>
              ))}
            </div>
          )}
          {!loadingCode && availableCodeProjects.length > 15 && (
            <div className="flex items-center justify-between border-t pt-1.5 hudby-border">
              <span className="hudby-muted text-[9px]">{codePage * 15 + 1}–{Math.min((codePage + 1) * 15, availableCodeProjects.length)} of {availableCodeProjects.length}</span>
              <div className="flex items-center gap-1">
                <button type="button" onClick={() => setCodePage((p) => Math.max(0, p - 1))} disabled={codePage === 0} className="hudby-muted flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30"><ChevronLeft size={11} /> Prev</button>
                <span className="hudby-muted text-[9px]">{codePage + 1}/{codePageCount}</span>
                <button type="button" onClick={() => setCodePage((p) => Math.min(codePageCount - 1, p + 1))} disabled={codePage >= codePageCount - 1} className="hudby-muted flex items-center gap-1 px-1.5 py-1 text-[9px] disabled:opacity-30">Next <ChevronRight size={11} /></button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 border-t pt-2.5 hudby-border">
        <div className="min-w-0"><LanguagePicker value={language || ""} onChange={onLanguageChange} compact botCompact /></div>
        <ChatModelPicker value={modelId} options={modelOptions} onChange={onModelChange} />
      </div>
    </div>
  );
}
