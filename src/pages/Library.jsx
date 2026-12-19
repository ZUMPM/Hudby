import {stageEditorProject} from "@/lib/editorProjectTransfer";
import {openStoryboardFromLibrary} from "@/lib/storyboardLibraryEditor";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { openStudioMedia } from "@/components/hudby/StudioMediaPicker";
import { getCreativeTemplate, blankDesign, editorStartOptions } from "@/lib/creativeTemplates";
import "@/components/hudby/StudioWorkflowPanel.css";
import "@/components/hudby/StudioIntuitiveWorkspace.css";
import "./CreativeLibrary.css";
import ElementLibraryPanel from "@/components/hudby/StudioElements";
import { listCreativeProjects, openCreativeProject, deleteCreativeProject, fetchCreativeMedia } from "@/lib/creativeProjects";
import { supabase } from "@/lib/supabaseClient";
import {
  LibraryBig, Files, Image as ImageIcon, Film, AudioLines, Search, RefreshCw,
  FileText, Download, Play, ExternalLink, Clock3, CheckCircle2, Loader2, AlertCircle, X, Folder, Pencil, Upload, Trash2,
} from "lucide-react";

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
  const [showExpired,setShowExpired]=useState(false);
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
  const navigate=useNavigate();
  const setEditor=async(project)=>{if(!project)return;try{const id=await stageEditorProject(project);navigate("/"+project.kind,{state:{editorProjectTransfer:id}});}catch(e){setEditorError(e.message||"Could not open editor.");}};
  const [editorBusy,setEditorBusy]=useState(false);
  const editorAbort=useRef(null);
  const [storyProgress,setStoryProgress]=useState("");
  useEffect(()=>()=>editorAbort.current?.abort(),[]);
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
  const startBlank=async()=>{setEditorBusy(true);setEditorError("");try{await setEditor(await blankDesign(requestedTemplate));}catch(e){setEditorError(e.message||"Could not start template.");}finally{setEditorBusy(false);}};
  const refreshProjects=useCallback(async()=>{try{setProjects(await listCreativeProjects());}catch(e){setEditorError(e.message||"Saved projects could not be loaded.");}},[]);
  const launchProject=useCallback(async(id)=>{setEditorBusy(true);setEditorError("");try{await setEditor(await openCreativeProject(id));setPreview(null);}catch(e){setEditorError(e.message||"Could not open project.");}finally{setEditorBusy(false);}},[]);
  useEffect(()=>{refreshProjects();},[refreshProjects]);
  useEffect(()=>{const id=searchParams.get("project");if(id){launchProject(id);setSearchParams({}, {replace:true});}},[searchParams,launchProject,setSearchParams]);
  const startUpload=async(event)=>{const file=event.target.files?.[0];event.target.value="";if(!file)return;const kind=file.type.startsWith("image/")&&file.type!=="image/svg+xml"?"image":file.type.startsWith("video/")?"video":null;if(!kind||requestedKind&&kind!==requestedKind){setEditorError("Choose a supported "+(requestedKind||"image or video")+" file.");return;}setEditorError("");setEditorBusy(true);try{await setEditor({kind,name:file.name.replace(/\.[^.]+$/,""),source:{name:file.name,blob:file},...startOptions(kind)});}finally{setEditorBusy(false);}};
  const mediaKind=(item)=>item?.kind==="image"||item?.mime_type?.startsWith("image/")?"image":item?.kind==="video"||item?.mime_type?.startsWith("video/")?"video":null;
  const editPreview=async()=>{const kind=mediaKind(preview),url=preview?.url||preview?.preview_url||previewUrl;if(!kind||!url)return;setEditorBusy(true);setPreviewError("");try{const source=await fetchCreativeMedia(url,preview.title,kind);await setEditor({kind,name:preview.title.slice(0,100),source,...startOptions(kind)});setPreview(null);}catch(e){setPreviewError(e.message||"Could not open editor.");}finally{setEditorBusy(false);}};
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
      const paths = imageFiles.map(file=>file.storage_path);
      let signed = [];
      if(paths.length){
        try{
          const {data,error}=await supabase.storage.from("chat-attachments").createSignedUrls(paths,3600);
          if(error||!Array.isArray(data))throw error||new Error("Could not sign image previews.");
          signed=data;
        }catch{
          signed=await Promise.all(paths.map(async path=>{
            const response=await supabase.storage.from("chat-attachments").createSignedUrl(path,3600).catch(()=>null);
            return {path,signedUrl:response?.data?.signedUrl||""};
          }));
        }
      }
      const previewMap=new Map(signed.filter(row=>row?.signedUrl&&!row.error).map(row=>[row.path,row.signedUrl]));
      setFiles(savedFiles.map(file=>({...file,preview_url:previewMap.get(file.storage_path)||""})));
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
      id: "video:" + generation.id, kind: "video", title: Number.isInteger(generation.settings?.storyboard?.index) && Number.isInteger(generation.settings?.storyboard?.total)
        ? "Scene "+generation.settings.storyboard.index+" of "+generation.settings.storyboard.total+" · "+(generation.prompt || "Generated clip")
        : generation.prompt || generation.settings?.tool || "Generated video",
      subtitle: generation.settings?.storyboard?.id ? "Story scene · "+(generation.actual_model || generation.model || "HUDBY Video") : generation.actual_model || generation.model || "HUDBY Video", date: generation.created_at,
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
  const visibleProjects=projects.filter(p=>p.name.toLowerCase().includes(search.trim().toLowerCase()));
  const directEdit=async(item)=>{const kind=mediaKind(item);if(!kind||editorBusy||isExpired(item,Date.now()))return;setEditorBusy(true);setEditorError("");try{
    if(item.kind==="video"&&item.generation?.settings?.storyboard?.id){
      const controller=new AbortController();editorAbort.current=controller;
      const project=await openStoryboardFromLibrary(item.generation,videos,{signal:controller.signal,onProgress:setStoryProgress});
      if(!controller.signal.aborted){await setEditor(project);setPreview(null);}
      return;
    }
    const result=await openStudioMedia(item.kind==="file"?{type:"upload",path:item.storage_path,title:item.title}:{type:"generated",url:item.url,generationId:item.generation?.id,title:item.title},kind);await setEditor({kind,name:item.title.slice(0,100),source:result.source,...startOptions(kind)});setPreview(null);}catch(e){if(e.name!=="AbortError")setEditorError(e.message||"Could not open editor.");}finally{editorAbort.current=null;setStoryProgress("");setEditorBusy(false);}};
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
        <div className="cl-header"><div><h1 className="hudby-text-bright text-[25px] font-semibold tracking-tight" style={{fontFamily:"var(--font-heading)"}}>Library</h1><p className="hudby-muted mt-1 text-[12px]">Your projects, media and reusable assets.</p></div><div className="cl-header-actions"><button type="button" className="cl-header-elements" onClick={()=>setFilter(filter==="elements"?"all":"elements")}>{filter==="elements"?<LibraryBig size={14}/>:<ImageIcon size={14}/>} {filter==="elements"?"Back to Library":"Saved elements"}</button><input ref={uploadRef} type="file" accept={requestedKind?requestedKind+"/*":"image/*,video/*"} hidden onChange={startUpload}/><button type="button" className="hudby-glass-btn" onClick={()=>uploadRef.current?.click()} title="Open a local image or video in the editor; save a project to keep it"><Upload size={14}/> Open file</button><button type="button" className="cl-refresh" aria-label="Refresh Library" onClick={()=>{loadLibrary(true);refreshProjects();}} disabled={refreshing}>{refreshing?<Loader2 size={15} className="animate-spin"/>:<RefreshCw size={15}/>}</button></div></div>
        {editorIntent && <section className="swp-intent"><div className="swp-intent-copy"><div className="swp-eyebrow">{requestedTemplate?"Editable template":"Editing workspace"}</div><h2>{requestedTemplate?.name||({Adjust:"Crop & transform",Filters:"Photo adjustments",Layers:"Text & layers",Clip:"Timeline editor",Color:"Color grading",Text:"Titles & overlays",Audio:"Audio mixer"}[requestedTool]||"Edit media")}</h2><p>{requestedTemplate?.kind==="image"?"Start with a ready-made canvas, or apply the editable layout to your own image.":"Choose an existing asset below, or import a source file to open the requested tool."}</p></div><div className="swp-intent-actions">{requestedTemplate?.kind==="image"&&<button type="button" disabled={editorBusy} onClick={startBlank}>Start template</button>}<button type="button" disabled={editorBusy} onClick={()=>uploadRef.current?.click()}><Upload size={14}/> Import media</button><button type="button" onClick={clearIntent} aria-label="Clear editing selection"><X size={15}/></button></div></section>}
        <div className="cl-search-row"><div className="hudby-popup-search cl-search rounded-lg border hudby-border"><Search size={15}/><input value={search} onChange={event=>setSearch(event.target.value)} placeholder="Search everything in your library…" aria-label="Search Library" className="hudby-search-input"/>{search.trim()&&<button type="button" className="cl-clear-search" aria-label="Clear library search" onClick={()=>setSearch("")}><X size={14}/></button>}</div></div>
        {filter==="projects"&&<div className="cl-back"><button type="button" onClick={()=>setFilter("all")}>‹ Library</button><h2>All projects</h2></div>}
        {filter==="elements"&&<div className="cl-back"><button type="button" onClick={()=>setFilter("all")}>‹ Library</button></div>}
        {errors.length > 0 && <div role="status" className="mb-4 flex items-start gap-2 rounded-xl border px-3 py-2.5 text-[11px] hudby-border hudby-surface-2"><AlertCircle size={14} className="mt-0.5 shrink-0" /><div>{errors.join(" ")}</div></div>}
        {editorError && <div role="alert" className="mb-3 rounded-lg border hudby-border p-3 text-xs text-red-400">{editorError}</div>}
        {projectNotice && <div role="status" className="mb-3 rounded-lg border hudby-border p-3 text-xs">{projectNotice}</div>}
        {editorBusy && <div role="status" className="mb-3 flex items-center gap-2 text-xs hudby-muted"><Loader2 size={14} className="animate-spin"/> {storyProgress||"Opening project…"}</div>}
        {(filter==="projects"||filter==="all")&&visibleProjects.length>0&&<section className="cl-projects-section"><div className="cl-section-heading"><div><h2>{filter==="projects"?"Saved projects":"Continue editing"}</h2><p>Your private editable projects</p></div>{filter==="all"&&visibleProjects.length>3&&<button type="button" onClick={()=>setFilter("projects")}>View all projects</button>}</div><div className="cl-projects-grid">{visibleProjects.slice(0,filter==="all"?3:undefined).map(p=><article key={p.id} className="cl-project-card"><button type="button" className="cl-project-open" disabled={editorBusy} onClick={()=>launchProject(p.id)}><span className="cl-project-icon">{p.kind==="image"?<ImageIcon size={21}/>:<Film size={21}/>}</span><span className="cl-project-details"><strong title={p.name}>{p.name}</strong><small>{p.kind==="image"?"Image project":"Video project"} · {formatDate(p.createdAt)}</small></span><span className="cl-project-continue">Continue</span></button><button type="button" className="cl-project-delete" title={"Delete "+p.name} aria-label={"Delete "+p.name} disabled={editorBusy} onClick={()=>removeProject(p.id)}><Trash2 size={14}/></button></article>)}</div></section>}
        {!["elements","projects"].includes(filter)&&<div className="cl-media-bar"><div><h2>Media</h2><small>{loading?"Loading media…":visibleItems.length+" "+(visibleItems.length===1?"item":"items")}</small></div><div className="cl-media-filters">{expiredCount>0&&<button type="button" aria-pressed={showExpired} onClick={()=>setShowExpired(v=>!v)}>{showExpired?"Hide expired":"Show expired ("+expiredCount+")"}</button>}<select aria-label="Media type" value={filter} onChange={e=>setFilter(e.target.value)}>{FILTERS.filter(t=>!["projects","elements"].includes(t.id)).map(t=><option key={t.id} value={t.id}>{t.id==="all"?"All media":t.label}</option>)}</select></div></div>}
        {filter==="elements" ? <ElementLibraryPanel search={search}/> : filter==="projects" ? (visibleProjects.length===0 && <div className="hudby-border hudby-surface rounded-xl border p-10 text-center text-xs hudby-muted">No saved creative projects match. Open an image or video to start editing.</div>) : loading ? (
          <div className="flex min-h-48 items-center justify-center gap-2 hudby-muted text-[12px]"><Loader2 size={16} className="animate-spin" />Loading your Library…</div>
        ) : visibleItems.length === 0 ? (
          <div className="hudby-border hudby-surface rounded-2xl border px-5 py-14 text-center">
            <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl hudby-surface-2 hudby-muted"><LibraryBig size={19} /></div>
            <p className="hudby-text-bright text-[13px] font-medium">{expiredCount&&!showExpired?"No available assets":search ? "No matches found" : "Your Library is empty"}</p>
            <p className="hudby-muted mx-auto mt-1 max-w-sm text-[11.5px]">{expiredCount&&!showExpired?"Use Show expired to view older outputs.":search ? "Try a different search term." : "Files you save and media you create with HUDBY will appear here."}</p>
          </div>
        ) : (
          <div className="grid gap-3 si-library-grid cl-media-grid">
            {visibleItems.map((item) => {
              const Icon = item.kind === "image" || String(item.mime_type || "").toLowerCase().startsWith("image/") ? ImageIcon : item.kind === "video" ? Film : item.kind === "audio" ? AudioLines : FileText;
              const imageUrl = item.kind === "image" && !item.expired ? item.url : item.kind === "file" && String(item.mime_type || "").startsWith("image/") ? item.preview_url : "";
              return (
                <article key={item.id} data-kind={item.kind} className="cl-card hudby-border hudby-surface group overflow-hidden rounded-xl border transition-colors hover:border-[rgba(139,92,246,0.28)]">
                  <button type="button" onClick={() => openPreview(item)} disabled={editorBusy} className="cl-card-preview block w-full text-left">
                    <div className="cl-thumbnail flex h-36 items-center justify-center overflow-hidden hudby-surface-2">
                      {imageUrl ? <img src={imageUrl} alt={item.title} loading="lazy" decoding="async" referrerPolicy="no-referrer" className="h-full w-full object-cover" /> : <Icon size={30} className="hudby-muted opacity-70" />}
                    </div>
                    <div className="cl-card-meta p-3"><strong className="cl-card-title" title={item.title}>{item.title}</strong><div className="cl-card-subline"><span title={item.subtitle}>{item.kind==="file"?"Uploaded file":item.subtitle}</span><time>{formatDate(item.date)}</time></div><div className={"cl-card-retention"+(isExpired(item,now)?" expired":"")}>{item.kind==="file"?<><CheckCircle2 size={12}/> Saved file</>:isExpired(item,now)?<><Clock3 size={12}/> Expired</>:<><Clock3 size={12}/> {formatRemaining(item.expires_at||(item.kind==="image"?item.generation?.expires_at:null),now)}</>}</div></div>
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

    </div>
  );
}
