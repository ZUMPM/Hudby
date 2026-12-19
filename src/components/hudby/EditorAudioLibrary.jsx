import {useEffect,useRef,useState} from "react";
import {AudioLines,ArrowLeft,Check,Loader2,Search} from "lucide-react";
import {supabase} from "@/lib/supabaseClient";
import {inspectAudioFile} from "@/lib/creativeAudio";

const LIMIT=20*1024*1024;
const available=row=>["completed","completed_settlement_pending"].includes(row.status)&&Number(row.output_bytes)>0&&Number(row.output_bytes)<=LIMIT&&(!row.expires_at||Date.parse(row.expires_at)>Date.now())&&(!row.settings?.expires_at||Date.parse(row.settings.expires_at)>Date.now());
const title=row=>row.settings?.title||row.tool?.replace(/-/g," ")||"Generated audio";
export default function EditorAudioLibrary({role,disabled,onSelect,onClose}){
 const [items,setItems]=useState([]),[query,setQuery]=useState(""),[loading,setLoading]=useState(true),[opening,setOpening]=useState(false),[error,setError]=useState(""),[selected,setSelected]=useState("");
 const owner=useRef(null),alive=useRef(false),abort=useRef(null);
 useEffect(()=>{alive.current=true;let cancelled=false;
  (async()=>{try{
   const {data:auth,error:authError}=await supabase.auth.getUser();if(authError||!auth?.user?.id)throw Error("Sign in again to access audio.");
   owner.current=auth.user.id;
   const {data,error}=await supabase.functions.invoke("audioStudio",{body:{action:"list"}});if(error||data?.error)throw Error(data?.error||error?.message||"Audio history unavailable.");
   const {data:current}=await supabase.auth.getUser();if(current?.user?.id!==owner.current)throw Error("Account changed. Reopen the editor.");
   if(!cancelled)setItems((data?.generations||[]).filter(available));
  }catch(e){if(!cancelled)setError(e.message||"Could not load audio.");}finally{if(!cancelled)setLoading(false);}})();
  return()=>{cancelled=true;alive.current=false;abort.current?.abort();};
 },[]);
 const attach=async()=>{
  const item=items.find(x=>x.id===selected);if(!item||!available(item)||opening||disabled)return;
  setOpening(true);setError("");const controller=new AbortController();abort.current=controller;
  try{
   const {data:current}=await supabase.auth.getSession();const session=current?.session;if(!session?.access_token||session.user?.id!==owner.current)throw Error("Sign in again to access audio.");
   const response=await fetch(import.meta.env.VITE_SUPABASE_URL+"/functions/v1/audioStudio?action=content&id="+encodeURIComponent(item.id),{headers:{Authorization:"Bearer "+session.access_token,apikey:import.meta.env.VITE_SUPABASE_ANON_KEY},cache:"no-store",signal:controller.signal});
   if(!response.ok)throw Error("This audio is no longer available.");
   const payload=await response.json();if(!payload.signed_url)throw Error("Audio is no longer available.");
   const media=await fetch(payload.signed_url,{cache:"no-store",credentials:"omit",signal:controller.signal});if(!media.ok)throw Error("Audio link expired. Reopen saved audio.");
   if(Number(media.headers.get("content-length"))>LIMIT)throw Error("Audio files must be 20 MB or smaller.");
   const blob=await media.blob();
   if(blob.size>LIMIT||!blob.type.startsWith("audio/"))throw Error("Choose supported audio up to 20 MB.");
   const asset=await inspectAudioFile(new File([blob],title(item),{type:blob.type}));
   const {data:auth}=await supabase.auth.getUser();if(auth?.user?.id!==owner.current)throw Error("Account changed. Reopen the editor.");
   if(alive.current&&!controller.signal.aborted)onSelect(asset);
  }catch(e){if(alive.current&&!controller.signal.aborted)setError(e.message||"Could not attach audio.");}
  finally{if(alive.current)setOpening(false);}
 };
 const visible=items.filter(x=>title(x).toLowerCase().includes(query.trim().toLowerCase()));
 return <div className="ce-audio-library"><div className="ce-audio-library-header"><button type="button" onClick={onClose} aria-label="Close saved audio"><ArrowLeft size={14}/></button><strong>{role==="Music"?"Choose music":"Choose narration"}</strong></div><label className="ce-audio-search"><Search size={13}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search audio" aria-label="Search saved audio"/></label>{error&&<p role="alert" className="ce-muted">{error}</p>}<div className="ce-audio-library-list">{loading?<p className="ce-muted"><Loader2 size={13} className="animate-spin"/> Loading audio…</p>:!visible.length?<p className="ce-muted">No available audio. Generate audio in Voice & Audio or upload a file.</p>:visible.map(item=><button type="button" key={item.id} disabled={opening||disabled} aria-pressed={selected===item.id} onClick={()=>setSelected(item.id)}><AudioLines size={15}/><span>{title(item)}</span>{selected===item.id&&<Check size={13}/>}</button>)}</div><button type="button" className="ce-primary" disabled={loading||opening||disabled||!visible.some(x=>x.id===selected)} onClick={attach}>{opening?"Loading track…":"Add "+role.toLowerCase()}</button></div>;
}
