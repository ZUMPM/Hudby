import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense } from "react";
import { useSearchParams } from "react-router-dom";
import { openStudioMedia } from "@/components/hudby/StudioMediaPicker";
import "./CreativeLibrary.css";
import { getCreativeTemplate, blankDesign, editorStartOptions } from "@/lib/creativeTemplates";
import "@/components/hudby/StudioWorkflowPanel.css";
import "@/components/hudby/StudioIntuitiveWorkspace.css";
import ElementLibraryPanel from "@/components/hudby/StudioElements";
import { listCreativeProjects, openCreativeProject, deleteCreativeProject, fetchCreativeMedia } from "@/lib/creativeProjects";
import { supabase } from "@/lib/supabaseClient";
import {
  LibraryBig, Files, Image as ImageIcon, Film, AudioLines, Search, RefreshCw,
  FileText, Download, Play, ExternalLink, Clock3, Loader2, AlertCircle, X, Folder, Pencil, Upload, Trash2, Grid2X2, List,
} from "lucide-react";

const CreativeEditor=lazy(()=>import("@/components/hudby/CreativeEditor"));
const FILTERS = [
  { id: "all", label: "All", icon: LibraryBig },
  { id: "elements", label: "Elements", icon: ImageIcon },
  { id: "projects", label: "Projects", icon: Folder },
  { id: "files", label: "Files", icon: Files },
  { id: "images", label: "Images", icon: ImageIcon },
  { id: "videos", label: "Videos", icon: Film },
  { id: "audio", label: "Audio", icon: AudioLines },
];

const invokeStudio = async (name, body) => {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) throw new Error(error.message || `Could not load ${name} history.`);
  if (data?.error) throw new Error(data.error);
  return data || {};
};

const formatDate = (value) => value ? new Date(value).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" }) : "Saved";
const isExpired = (item, now) => Boolean(item.expired || (item.expires_at && Date.parse(item.expires_at) <= now) || item.status === "expired");
const formatRemaining = (expiresAt, now) => {
  if (!expiresAt) return "Temporary output";
  const remaining = Date.parse(expiresAt) - now;
  if (remaining <= 0) return "Expired";
  const hours = Math.floor(remaining / 3_600_000);
  const minutes = Math.floor((remaining % 3_600_000) / 60_000);
  return hours > 0 ? `Expires in ${hours}h ${minutes}m` : `Expires in ${Math.max(1, minutes)}m`;
};

export default function Library() {
  const [filter, setFilter] = useState("all");
  const [now, setNow] = useState(Date.now());
  const [search, setSearch] = useState("");
  const [view,setView]=useState("grid"),[showExpired,setShowExpired]=useState(false);
  const [files, setFiles] = useState([]);
  const [images, setImages] = useState([]);
  const [videos, setVideos] = useState([]);
  const [audio, setAudio] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [errors, setErrors] = useState([]);
  const [preview, setPreview] = useState(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState("");
  const [previewUrl, setPreviewUrl] = useState("");
  const [projects,setProjects]=useState([]);
  const [editor,setEditor]=useState(null);
  const [editorBusy,setEditorBusy]=useState(false);
  const [editorError,setEditorError]=useState("");
  const [projectNotice,setProjectNotice]=useState("");
  const [searchParams,setSearchParams]=useSearchParams();
  const uploadRef=useRef(null), previewRequest=useRef(0), openedAsset=useRef("");
  const requestedKind=["image","video"].includes(searchParams.get("media"))?searchParams.get("media"):null;
  const requestedTool=searchParams.get("edit");
  const requestedTemplate=getCreativeTemplate(searchParams.get("template"),requestedKind);
  const requestedAsset=searchParams.get("asset");
  const editorIntent=Boolean(requestedTool||requestedTemplate);
  const startOptions=(kind)=>editorStartOptions(kind,requestedTool,getCreativeTemplate(searchParams.get("template"),kind));
  useEffect(()=>{if(searchParams.get("view")==="projects")setFilter("projects");else if(searchParams.get("view")==="elements")setFilter("elements");else if(requestedKind)setFilter(requestedKind==="image"?"images":"videos");},[requestedKind,searchParams]);
  const clearIntent=()=>setSearchParams({}, {replace:true});
  const startBlank=async()=>{setEditorBusy(true);setEditorError("");try{setEditor(await blankDesign(requestedTemplate));}catch(e){setEditorError(e.message||"Could not start template.");}finally{setEditorBusy(false);}};
  const refreshProjects=useCallback(async()=>{try{setProjects(await listCreativeProjects());}catch(e){setEditorError(e.message||"Saved projects could not be loaded.");}},[]);
  const launchProject=useCallback(async(id)=>{setEditorBusy(true);setEditorError("");try{setEditor(await openCreativeProject(id));setPreview(null);}catch(e){setEditorError(e.message||"Could not open project.");}finally{setEditorBusy(false);}},[]);
  useEffect(()=>{refreshProjects();},[refreshProjects]);
  useEffect(()=>{const id=searchParams.get("project");if(id){launchProject(id);setSearchParams({}, {replace:true});}},[searchParams,launchProject,setSearchParams]);
  const startUpload=(event)=>{const file=event.target.files?.[0];event.target.value="";if(!file)return;const kind=file.type.startsWith("image/")&&file.type!=="image/svg+xml"?"image":file.type.startsWith("video/")?"video":null;if(!kind||requestedKind&&kind!==requestedKind){setEditorError("Choose a supported "+(requestedKind||"image or video")+" file.");return;}setEditorError("");setEditor({kind,name:file.name.replace(/\.[^.]+$/,""),source:{name:file.name,blob:file},...startOptions(kind)});};
  const mediaKind=(item)=>item?.kind==="image"||item?.mime_type?.startsWith("image/")?"image":item?.kind==="video"||item?.mime_type?.startsWith("video/")?"video":null;
  const editPreview=async()=>{const kind=mediaKind(preview),url=preview?.url||preview?.preview_url||previewUrl;if(!kind||!url)return;setEditorBusy(true);setPreviewError("");try{const source=await fetchCreativeMedia(url,preview.title,kind);setEditor({kind,name:preview.title.slice(0,100),source,...startOptions(kind)});setPreview(null);}catch(e){setPreviewError(e.message||"Could not open editor.");}finally{setEditorBusy(false);}};
  const removeProject=async(id)=>{if(!window.confirm("Delete this saved creative project and its private copies? The original media will not be affected."))return;try{await deleteCreativeProject(id);setProjects(current=>current.filter(p=>p.id!==id));}catch(e){setEditorError(e.message||"Could not delete project.");}};

  const loadLibrary = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true); else setLoading(true);
    setErrors([]);
    const [fileResult, imageResult, videoResult, audioResult] = await Promise.allSettled([
      supabase.from("user_sources").select("id,title,content,source_type,mime_type,source_url,storage_path,tags,created_at").order("created_at", { ascending: false }).limit(500),
      invokeStudio("imageStudio", { action: "list" }),
      invokeStudio("videoStudio", { action: "list" }),
      invokeStudio("audioStudio", { action: "list" }),
    ]);
    if (fileResult.status === "fulfilled" && !fileResult.value.error) {
      const savedFiles = (fileResult.value.data || []).filter((file) => file.source_type === "file");
      const imageFiles = savedFiles.filter((file) => String(file.mime_type || "").toLowerCase().startsWith("image/") && file.storage_path).slice(0, 100);
      const imagePreviews = await Promise.all(imageFiles.map(async (file) => {
        const { data } = await supabase.storage.from("chat-attachments").createSignedUrl(file.storage_path, 3600);
        return [file.id, data?.signedUrl || ""];
      }).map((promise) => promise.catch(() => ["", ""])));
      const previewMap = new Map(imagePreviews);
      setFiles(savedFiles.map((file) => ({ ...file, preview_url: previewMap.get(file.id) || "" })));
    }
    else setErrors((current) => [...current, "Your saved files could not be loaded."]);
    if (imageResult.status === "fulfilled") setImages(imageResult.value.generations || []);
    else setErrors((current) => [...current, "Image history could not be loaded."]);
    if (videoResult.status === "fulfilled") setVideos(videoResult.value.generations || []);
    else setErrors((current) => [...current, "Video history could not be loaded."]);
    if (audioResult.status === "fulfilled") setAudio(audioResult.value.generations || []);
    else setErrors((current) => [...current, "Voice & Audio history could not be loaded."]);
    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => { loadLibrary(); }, [loadLibrary]);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(interval);
  }, []);


  useEffect(() => () => { if (previewUrl) URL.revokeObjectURL(previewUrl); }, [previewUrl]);

  const openPreview = async (item) => {
    const request=++previewRequest.current;
    setPreview(item);
    setPreviewUrl("");
    setPreviewLoading(false);
    setPreviewError("");
    if (item.kind === "file" && item.content && !mediaKind(item)) return;
    if (item.kind === "file" && item.preview_url) return;
    if (item.kind === "image" && item.url) {
      if (item.expired) setPreviewError("This temporary image has expired and cannot be recovered.");
      return;
    }
    if (item.kind === "file" && item.storage_path) {
      setPreviewLoading(true);
      try {
        const { data, error } = await supabase.storage.from("chat-attachments").createSignedUrl(item.storage_path, 3600);
        if (error || !data?.signedUrl) throw new Error(error?.message || "This file is not available.");
        if(request===previewRequest.current)setPreviewUrl(data.signedUrl);
      } catch (error) { if(request===previewRequest.current)setPreviewError(error.message || "Could not open this file."); }
      finally { if(request===previewRequest.current)setPreviewLoading(false); }
      return;
    }
    if (!["video", "audio"].includes(item.kind) || !item.generation) return;
    setPreviewLoading(true);
    try {
      const { data: sessionData } = await supabase.auth.getSession();
      const token = sessionData?.session?.access_token;
      if (!token) throw new Error("Please sign in again to access this media.");
      const studio = item.kind === "video" ? "videoStudio" : "audioStudio";
      const endpoint = `${import.meta.env.VITE_SUPABASE_URL}/functions/v1/${studio}?action=content&id=${encodeURIComponent(item.generation.id)}`;
      const response = await fetch(endpoint, { headers: { Authorization: `Bearer ${token}`, apikey: import.meta.env.VITE_SUPABASE_ANON_KEY }, cache: "no-store" });
      if (!response.ok) {
        const payload = await response.json().catch(() => ({}));
        throw new Error(payload.error || "This temporary output is unavailable or expired.");
      }
      if (item.kind === "audio") {
        const payload = await response.json().catch(() => ({}));
        if (!payload.signed_url) throw new Error(payload.error || "Audio output is no longer available.");
        const audioResponse = await fetch(payload.signed_url, { cache: "no-store" });
        if (!audioResponse.ok) throw new Error("The secure audio link expired. Try refreshing the Library.");
        const blob=await audioResponse.blob();if(request===previewRequest.current)setPreviewUrl(URL.createObjectURL(blob));
      } else {
        const blob=await response.blob();if(request===previewRequest.current)setPreviewUrl(URL.createObjectURL(blob));
      }
    } catch (error) { if(request===previewRequest.current)setPreviewError(error.message || "Could not load this media."); }
    finally { if(request===previewRequest.current)setPreviewLoading(false); }
  };

  const items = useMemo(() => {
    const fileItems = files.map((file) => ({
      id: "file:" + file.id, kind: "file", title: file.title || "Untitled file", preview_url: file.preview_url,
      subtitle: file.mime_type || file.source_type || "Saved file", date: file.created_at,
      content: file.content || "", storage_path: file.storage_path, source: file,
      mime_type: file.mime_type || "",
    }));
    const imageItems = images.flatMap((generation) => (generation.images || []).map((image, index) => ({
      id: `image:${generation.id}:${index}`, kind: "image", title: generation.prompt || "Generated image",
      subtitle: generation.actual_model || generation.model || "HUDBY Image", date: generation.created_at,
      url: image.url, mime_type: image.media_type || "image/*", expires_at: image.expires_at || generation.expires_at, expired: image.expires_at && Date.parse(image.expires_at) <= Date.now(),
      generation,
    })));
    const videoItems = videos.filter((generation) => generation.mode !== "analysis" && ["completed", "completed_settlement_pending"].includes(generation.status)).map((generation) => ({
      id: "video:" + generation.id, kind: "video", title: generation.prompt || generation.settings?.tool || "Generated video",
      subtitle: generation.actual_model || generation.model || "HUDBY Video", date: generation.created_at,
      status: generation.status, expires_at: generation.expires_at || generation.settings?.expires_at, generation,
    }));
    const audioItems = audio.filter((generation) => Number(generation.output_bytes) > 0 && ["completed", "completed_settlement_pending"].includes(generation.status)).map((generation) => ({
      id: "audio:" + generation.id, kind: "audio", title: generation.settings?.title || generation.tool?.replace(/-/g, " ") || "Generated audio",
      subtitle: generation.actual_model || generation.model || "HUDBY Voice & Audio", date: generation.created_at,
      status: generation.status, expires_at: generation.expires_at, generation,
    }));
    return [...fileItems, ...imageItems, ...videoItems, ...audioItems].sort((a, b) => Date.parse(b.date || 0) - Date.parse(a.date || 0));
  }, [files, images, videos, audio]);

  useEffect(()=>{if(!requestedAsset||loading||openedAsset.current===requestedAsset)return;openedAsset.current=requestedAsset;const item=items.find(entry=>entry.id===requestedAsset);if(item&&!isExpired(item,Date.now()))openPreview(item);else setEditorError("That output is not available. Choose another asset or import a file.");},[requestedAsset,loading,items]);
  const matchedItems = items.filter((item) => {
    const uploadedImage = item.kind === "file" && String(item.mime_type || "").toLowerCase().startsWith("image/");
    const categoryMatch = filter === "all" || filter === "files" && item.kind === "file" || filter === "images" && (item.kind === "image" || uploadedImage) || filter === "videos" && (item.kind === "video" || item.mime_type?.startsWith("video/")) || filter === "audio" && item.kind === "audio";
    return categoryMatch && (item.title + " " + item.subtitle).toLowerCase().includes(search.trim().toLowerCase());
  });

  const expiredCount=matchedItems.filter(item=>isExpired(item,now)).length;
  const visibleItems=showExpired?matchedItems:matchedItems.filter(item=>!isExpired(item,now));
  const directEdit=async(item)=>{const kind=mediaKind(item);if(!kind||editorBusy||isExpired(item,Date.now()))return;setEditorBusy(true);setEditorError("");try{const result=await openStudioMedia(item.kind==="file"?{type:"upload",path:item.storage_path,title:item.title}:{type:"generated",url:item.url,generationId:item.generation?.id,title:item.title},kind);setEditor({kind,name:item.title.slice(0,100),source:result.source,...startOptions(kind)});setPreview(null);}catch(e){setEditorError(e.message||"Could not open editor.");}finally{setEditorBusy(false);}};
  const downloadPreview = () => {
    const url = preview?.url || preview?.preview_url || previewUrl;
    if (!url) return;
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = preview?.title || `hudby-${preview?.kind || "file"}`;
    anchor.target = "_blank";
    anchor.rel = "noreferrer";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  };

  return (
    <div className="hudby-scroll h-full overflow-y-auto si-library">
      <div className="cl-container mx-auto max-w-6xl px-5 py-7 sm:px-6 lg:px-8">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
          <div>
            
            <h1 className="hudby-text-bright text-[25px] font-semibold tracking-tight" style={{ fontFamily: "var(--font-heading)" }}>Library</h1>
            <p className="hudby-muted mt-1 text-[12px]">Your media and saved projects.</p>
          </div>
          <div className="flex gap-2"><input ref={uploadRef} type="file" accept={requestedKind?requestedKind+"/*":"image/*,video/*"} hidden onChange={startUpload}/><button type="button" onClick={()=>uploadRef.current?.click()} className="hudby-glass-btn flex items-center gap-2 rounded-lg px-3 py-2 text-[11.5px]"><Upload size={13}/> Import media</button><button type="button" onClick={() => {loadLibrary(true);refreshProjects();}} disabled={refreshing} className="hudby-glass-btn-ghost flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11.5px] disabled:opacity-50">
            {refreshing ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Refresh
          </button></div>
        </div>

        {editorIntent && <section className="swp-intent"><div className="swp-intent-copy"><div className="swp-eyebrow">{requestedTemplate?"Editable template":"Editing workspace"}</div><h2>{requestedTemplate?.name||({Adjust:"Crop & transform",Filters:"Photo adjustments",Layers:"Text & layers",Clip:"Timeline editor",Color:"Color grading",Text:"Titles & overlays",Audio:"Audio mixer"}[requestedTool]||"Edit media")}</h2><p>{requestedTemplate?.kind==="image"?"Start with a ready-made canvas, or apply the editable layout to your own image.":"Choose an existing asset below, or import a source file to open the requested tool."}</p></div><div className="swp-intent-actions">{requestedTemplate?.kind==="image"&&<button type="button" disabled={editorBusy} onClick={startBlank}>Start template</button>}<button type="button" disabled={editorBusy} onClick={()=>uploadRef.current?.click()}><Upload size={14}/> Import media</button><button type="button" onClick={clearIntent} aria-label="Clear editing selection"><X size={15}/></button></div></section>}
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="flex max-w-full flex-wrap items-center gap-1 rounded-xl border p-1 hudby-border hudby-surface-2">
            {FILTERS.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" onClick={() => setFilter(id)} aria-pressed={filter === id}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11.5px] font-medium transition-colors ${filter === id ? "hudby-text-bright" : "hudby-muted hover:hudby-text"}`}
                style={filter === id ? { background: "rgba(var(--hudby-accent-rgb),0.14)", boxShadow: "inset 0 0 0 1px rgba(var(--hudby-accent-rgb),0.18)" } : undefined}>
                <Icon size={13} />{label}
              </button>
            ))}
          </div>
          <div className="hudby-popup-search min-w-0 flex-1 rounded-xl border hudby-border">
            <Search size={13} />
            <input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search library…" aria-label="Search library" className="hudby-search-input" />
          </div>
        </div>

        {filter!=="elements"&&filter!=="projects"&&<div className="cl-viewbar"><span>{loading?"Loading…":visibleItems.length+" "+(visibleItems.length===1?"asset":"assets")}</span>{expiredCount>0&&<button type="button" className="cl-expired" aria-pressed={showExpired} onClick={()=>setShowExpired(v=>!v)}>{showExpired?"Hide expired":"Show expired ("+expiredCount+")"}</button>}<div className="cl-viewswitch" role="group" aria-label="Library view"><button type="button" aria-pressed={view==="grid"} aria-label="Grid view" onClick={()=>setView("grid")}><Grid2X2 size={15}/></button><button type="button" aria-pressed={view==="list"} aria-label="List view" onClick={()=>setView("list")}><List size={16}/></button></div></div>}
        {errors.length > 0 && <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[11px] hudby-border hudby-surface-2"><AlertCircle size={14} className="mt-0.5 shrink-0" /><div>{errors.join(" ")}</div></div>}
        {editorError && <div role="alert" className="mb-3 rounded-lg border hudby-border p-3 text-xs text-red-400">{editorError}</div>}
        {projectNotice && <div role="status" className="mb-3 rounded-lg border hudby-border p-3 text-xs">{projectNotice}</div>}
        {editorBusy && !preview && <div role="status" className="mb-3 flex items-center gap-2 text-xs hudby-muted"><Loader2 size={14} className="animate-spin"/> Opening project…</div>}
        {(filter==="all"||filter==="projects") && projects.filter(p=>p.name.toLowerCase().includes(search.trim().toLowerCase())).length>0 && <section className="mb-5"><h2 className="mb-3 text-xs font-semibold hudby-text-bright">Saved creative projects</h2><div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 si-library-grid">{projects.filter(p=>p.name.toLowerCase().includes(search.trim().toLowerCase())).map(p=><article key={p.id} className="hudby-surface hudby-border rounded-xl border p-3 flex items-center gap-3"><button className="flex items-center gap-3 min-w-0 flex-1 text-left" disabled={editorBusy} onClick={()=>launchProject(p.id)}><span className="hudby-surface-2 rounded-lg p-3">{p.kind==="image"?<ImageIcon size={20}/>:<Film size={20}/>}</span><span className="min-w-0"><span className="block truncate text-xs font-semibold">{p.name}</span><span className="block hudby-muted text-[10px] mt-1 capitalize">{p.kind} project · {formatDate(p.createdAt)}</span></span></button><button aria-label={"Delete "+p.name} className="hudby-muted p-2" onClick={()=>removeProject(p.id)}><Trash2 size={14}/></button></article>)}</div></section>}
        {filter==="elements" ? <ElementLibraryPanel search={search}/> : filter==="projects" ? (projects.filter(p=>p.name.toLowerCase().includes(search.trim().toLowerCase())).length===0 && <div className="hudby-border hudby-surface rounded-xl border p-10 text-center text-xs hudby-muted">No saved creative projects match. Open an image or video to start editing.</div>) : loading ? (
          <div className="flex min-h-48 items-center justify-center gap-2 hudby-muted text-[12px]"><Loader2 size={16} className="animate-spin" />Loading your Library…</div>
        ) : visibleItems.length === 0 ? (
          <div className="hudby-border hudby-surface rounded-2xl border px-5 py-14 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl hudby-surface-2 hudby-muted"><LibraryBig size={19} /></div>
            <p className="hudby-text-bright text-[13px] font-medium">{expiredCount&&!showExpired?"No available assets":search ? "No matches found" : "Your Library is empty"}</p>
            <p className="hudby-muted mx-auto mt-1 max-w-sm text-[11.5px]">{expiredCount&&!showExpired?"Use Show expired to view older outputs.":search ? "Try a different search term." : "Files you save and media you create with HUDBY will appear here."}</p>
          </div>
        ) : (
          <div className={"grid gap-3 sm:grid-cols-2 lg:grid-cols-3 si-library-grid cl-media-grid"+(view==="list"?" cl-list":"")}>
            {visibleItems.map((item) => {
              const Icon = item.kind === "image" || String(item.mime_type || "").toLowerCase().startsWith("image/") ? ImageIcon : item.kind === "video" ? Film : item.kind === "audio" ? AudioLines : FileText;
              const imageUrl = item.kind === "image" && !item.expired ? item.url : item.kind === "file" && String(item.mime_type || "").startsWith("image/") ? item.preview_url : "";
              return (
                <article key={item.id} className="cl-card hudby-border hudby-surface group overflow-hidden rounded-xl border transition-colors hover:border-[rgba(139,92,246,0.28)]">
                  <button type="button" onClick={() => openPreview(item)} disabled={editorBusy} className="cl-card-preview block w-full text-left">
                    <div className="cl-thumbnail flex h-36 items-center justify-center overflow-hidden hudby-surface-2">
                      {imageUrl ? <img src={imageUrl} alt={item.title} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <Icon size={30} className="hudby-muted opacity-70" />}
                    </div>
                    <div className="cl-card-meta p-3">
                      <div className="hudby-text-bright truncate text-[12px] font-medium">{item.title}</div>
                      <div className="hudby-muted mt-1 flex items-center justify-between gap-2 text-[10.5px]"><span className="truncate">{item.subtitle}</span><span className="shrink-0">{formatDate(item.date)}</span></div>{item.kind === "file" ? <div className="mt-2"><span className="inline-flex items-center rounded-full border px-2 py-0.5 text-[9.5px] hudby-border hudby-muted">File</span></div> : <div className="mt-2 flex flex-wrap items-center gap-2 text-[10px]"><span className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 ${isExpired(item, now) ? "border-[rgba(239,68,68,0.22)] bg-[rgba(239,68,68,0.07)] text-[rgb(248,113,113)]" : "border-[rgba(34,197,94,0.22)] bg-[rgba(34,197,94,0.07)] text-[rgb(74,222,128)]"}`}><span className={`h-1.5 w-1.5 rounded-full ${isExpired(item, now) ? "bg-red-400" : "bg-green-400"}`} />{isExpired(item, now) ? "Expired" : "Available"}</span><span className="hudby-muted flex items-center gap-1"><Clock3 size={11} />{formatRemaining(item.expires_at || (item.kind === "image" ? item.generation?.expires_at : null), now)}</span></div>}
                    </div>
                  </button>
                  <div className="cl-card-actions flex items-center justify-between border-t px-3 py-2 hudby-border">
                    <span className="hudby-muted flex items-center gap-1 text-[10px] capitalize"><Icon size={11} />{item.kind === "audio" ? "Voice & Audio" : item.kind === "file" && String(item.mime_type || "").startsWith("image/") ? "Uploaded image" : item.kind}</span>
                    <div className="cl-action-group">{mediaKind(item)&&!isExpired(item,now)&&(item.kind!=="file"||item.storage_path)&&<button type="button" disabled={editorBusy} onClick={()=>directEdit(item)} className="cl-edit"><Pencil size={12}/> Edit</button>}<button type="button" disabled={editorBusy} onClick={() => openPreview(item)} className="hudby-muted flex items-center gap-1 rounded-md px-2 py-1 text-[10.5px] transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.1)] hover:hudby-text">
                      {item.kind === "video" || item.kind === "audio" ? <Play size={11} /> : <ExternalLink size={11} />} Open
                    </button></div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
        <p className="hudby-muted mt-5 flex items-center gap-1.5 text-[10.5px]"><Clock3 size={12} /> Generated media follows HUDBY's existing temporary retention policies.</p>
      </div>

      {preview && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" onMouseDown={(event) => { if (event.target === event.currentTarget && !editorBusy) {previewRequest.current++;setPreview(null);setPreviewUrl("");} }}>
          <div className="hudby-border hudby-surface flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border shadow-2xl">
            <div className="flex items-center gap-3 border-b px-4 py-3 hudby-border">
              <div className="min-w-0 flex-1"><div className="hudby-text-bright truncate text-[12.5px] font-semibold">{preview.title}</div><div className="hudby-muted text-[10.5px]">{preview.subtitle}</div></div>
              {mediaKind(preview) && (preview.url||preview.preview_url||previewUrl) && !previewLoading && !isExpired(preview,now) && <button type="button" disabled={editorBusy} onClick={editPreview} className="hudby-glass-btn flex items-center gap-2 rounded-lg px-3 py-2 text-xs">{editorBusy?<Loader2 size={14} className="animate-spin"/>:<Pencil size={14}/>} Edit media</button>}
              {(previewUrl||preview.url||preview.preview_url) && <button type="button" onClick={downloadPreview} title="Download" className="hudby-muted flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[rgba(var(--hudby-accent-rgb),0.1)]"><Download size={14} /></button>}
              <button type="button" disabled={editorBusy} onClick={() => {previewRequest.current++;setPreview(null);setPreviewUrl("");}} aria-label="Close preview" className="hudby-muted flex h-8 w-8 items-center justify-center rounded-lg hover:bg-[rgba(var(--hudby-accent-rgb),0.1)]"><X size={15} /></button>
            </div>
            <div className="hudby-scroll min-h-40 overflow-auto p-4">
              {previewLoading ? <div className="flex min-h-40 items-center justify-center gap-2 hudby-muted text-[12px]"><Loader2 size={15} className="animate-spin" />Loading secure preview…</div>
                : previewError ? <div className="flex min-h-40 items-center justify-center gap-2 text-[11.5px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}><AlertCircle size={14} />{previewError}</div>
                : preview.kind === "image" ? <img src={preview.url} alt={preview.title} className="mx-auto max-h-[68vh] max-w-full rounded-lg object-contain" />
                : preview.kind === "file" && String(preview.mime_type || "").startsWith("image/") && preview.preview_url ? <img src={preview.preview_url} alt={preview.title} className="mx-auto max-h-[68vh] max-w-full rounded-lg object-contain" />
                : mediaKind(preview)==="image" && previewUrl ? <img src={previewUrl} alt={preview.title} className="mx-auto max-h-[68vh] max-w-full rounded-lg object-contain" />
                : mediaKind(preview)==="video" && previewUrl ? <video src={previewUrl} controls playsInline className="mx-auto max-h-[68vh] max-w-full rounded-lg" />
                : preview.kind === "audio" && previewUrl ? <div className="flex min-h-40 items-center justify-center"><audio src={previewUrl} controls className="w-full max-w-xl" /></div>
                : preview.kind === "file" && preview.content ? <pre className="hudby-text whitespace-pre-wrap break-words text-[11.5px] leading-relaxed">{preview.content}</pre>
                : preview.kind === "file" && previewUrl ? <div className="flex min-h-40 items-center justify-center"><a href={previewUrl} target="_blank" rel="noreferrer" className="hudby-glass-btn flex items-center gap-2 rounded-lg px-4 py-2 text-[12px]"><Download size={13} />Open / download file</a></div>
                : <div className="hudby-muted flex min-h-40 items-center justify-center text-[11.5px]">This item is not available for preview.</div>}
            </div>
          </div>
        </div>
      )}
      {editor && <Suspense fallback={<div className="cl-editor-loading" role="status"><Loader2 size={18} className="animate-spin"/> Opening editor…</div>}><CreativeEditor key={editor.id||editor.source.name} project={editor} onClose={()=>{setEditor(null);clearIntent();}} onSaved={(record)=>{clearIntent();setProjects(current=>[record,...current]);setProjectNotice("Saved a new private creative project.");setEditor(null);setFilter("projects");}}/></Suspense>}
    </div>
  );
}
