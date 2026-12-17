import { useState, useId, useRef, useEffect } from "react";
import { createPortal } from "react-dom";
import { AUDIO_ACCEPT, inspectAudioFile, audioDurationLabel } from "@/lib/creativeAudio";
import { Info, Check, Plus, Trash2, Music2, Upload, X, ChevronDown, ArrowRight, Loader2, Mic } from "lucide-react";
import "./StudioCreativeControls.css";
export function HelpTip({text}) {
  const [pos,setPos]=useState(null);
  const anchor=useRef(null),id=useId();
  const show=()=>{const rect=anchor.current?.getBoundingClientRect();if(rect)setPos({left:Math.max(12,Math.min(rect.right-224,window.innerWidth-236)),top:rect.top>110?rect.top-8:rect.bottom+8,above:rect.top>110});};
  useEffect(()=>{if(!pos)return;const hide=()=>setPos(null);window.addEventListener("scroll",hide,true);window.addEventListener("resize",hide);return()=>{window.removeEventListener("scroll",hide,true);window.removeEventListener("resize",hide);};},[pos]);
  return <span ref={anchor} className="scc-help" tabIndex={0} aria-label={text} aria-describedby={pos?id:undefined} onMouseEnter={show} onMouseLeave={()=>setPos(null)} onFocus={show} onBlur={()=>setPos(null)} onKeyDown={e=>{if(e.key==="Escape")setPos(null);}}><Info size={13}/>{pos&&createPortal(<span id={id} className="scc-floating-tooltip" role="tooltip" style={{left:pos.left,top:pos.top,transform:pos.above?"translateY(-100%)":undefined}}>{text}</span>,document.body)}</span>;
}
const STYLES=[
 {id:"photo",label:"Photographic",direction:"natural photographic lighting, lifelike texture, realistic optics",colors:["#9baab0","#e8c5a0","#48636b"],type:"photo"},
 {id:"cinema",label:"Cinematic",direction:"cinematic framing, rich filmic contrast, controlled highlights and shadows",colors:["#192b3b","#ed9d5e","#376d75"],type:"cinema"},
 {id:"editorial",label:"Editorial",direction:"refined editorial photography, sculptural composition, elegant restrained palette",colors:["#e2d5c5","#af6e58","#61544e"],type:"minimal"},
 {id:"illustration",label:"Illustration",direction:"expressive digital illustration, clean shapes, thoughtfully composed color palette",colors:["#c5b8ea","#f4b36b","#626fa8"],type:"illustration"},
 {id:"anime",label:"Anime",direction:"anime-inspired hand-drawn animation aesthetic, expressive linework, cel shading",colors:["#e8bdd0","#f7e2af","#6f829c"],type:"illustration"},
 {id:"3d",label:"3D render",direction:"polished three-dimensional render, physically based materials, soft studio shadows",colors:["#242b42","#b6a7f0","#6d9fbc"],type:"3d"},
 {id:"noir",label:"Monochrome",direction:"black and white photography, deliberate tonal contrast, classic monochrome",colors:["#292929","#e2e2e2","#777777"],type:"cinema"},
 {id:"watercolor",label:"Watercolor",direction:"transparent watercolor washes, textured paper, delicate edges and pigment variations",colors:["#eae1d3","#cda4b9","#8ba9a2"],type:"illustration"},
];
export function styleDirection(id){return STYLES.find(s=>s.id===id)?.direction||"";}
function StyleSample({style}) {
 const id=useId().replace(/:/g,""),[a,b,c]=style.colors;
 return <svg viewBox="0 0 120 72" aria-hidden="true" className="scc-style-art"><defs><linearGradient id={id+"bg"} x1="0" y1="0" x2="1" y2="1"><stop stopColor={a}/><stop offset="1" stopColor={c}/></linearGradient><radialGradient id={id+"orb"} cx=".3" cy=".24" r=".85"><stop stopColor="#fff" stopOpacity=".8"/><stop offset=".35" stopColor={b}/><stop offset="1" stopColor={c}/></radialGradient></defs><rect width="120" height="72" fill={"url(#"+id+"bg)"}/>{style.type==="minimal"?<><rect x="25" y="13" width="70" height="47" rx="2" fill={b}/><circle cx="66" cy="34" r="16" fill={c}/><path d="M32 54H88" stroke={a} strokeWidth="2"/></>:style.type==="3d"?<><ellipse cx="60" cy="59" rx="31" ry="7" fill="#000" opacity=".24"/><circle cx="60" cy="34" r="24" fill={"url(#"+id+"orb)"}/></>:<><circle cx="82" cy="22" r="12" fill={b}/><path d="M0 57L34 23L63 58L83 40L120 62V72H0Z" fill={c}/><path d="M0 64L30 44L57 64L88 48L120 66V72H0Z" fill={a} opacity=".9"/>{style.type==="cinema"&&<><rect width="120" height="7" fill="#101010"/><rect y="65" width="120" height="7" fill="#101010"/></>}</>}</svg>;
}
export function StylePicker({value,onChange,disabled}) {return <div className="scc-style"><div className="scc-label"><span>Visual style</span><HelpTip text="Illustrated style swatches, not generated previews. Selection adds visual direction to the generation prompt."/></div><div className="scc-style-grid"><button type="button" className={"scc-style-card"+(!value?" active":"")} disabled={disabled} onClick={()=>onChange("")}><div className="scc-style-auto">Auto</div><span>Model decides</span></button>{STYLES.map(s=><button type="button" key={s.id} disabled={disabled} aria-pressed={value===s.id} className={"scc-style-card"+(value===s.id?" active":"")} onClick={()=>onChange(s.id)}><StyleSample style={s}/><span>{s.label}{value===s.id&&<Check size={11}/>}</span></button>)}</div></div>;}
export function StoryBeats({beats,onChange,disabled}) {return <details className="scc-disclosure"><summary>Story sequence <span>{beats.filter(b=>b.trim()).length||"Optional"}</span></summary><div className="scc-disclosure-body"><div className="scc-label"><span>Ordered beats</span><HelpTip text="Describe the order of events within one generated clip. This does not create separate clips or guarantee exact timing."/></div>{beats.map((beat,i)=><div className="scc-beat" key={i}><span>{i+1}</span><textarea rows={2} maxLength={300} disabled={disabled} value={beat} placeholder={i===0?"Opening action":i===beats.length-1?"Ending action":"Next action"} onChange={e=>onChange(beats.map((b,j)=>j===i?e.target.value:b))}/><button type="button" disabled={disabled||beats.length===1} aria-label={"Remove beat "+(i+1)} onClick={()=>onChange(beats.filter((_,j)=>j!==i))}><Trash2 size={13}/></button></div>)}{beats.length<6&&<button type="button" className="scc-add" disabled={disabled} onClick={()=>onChange([...beats,""])}><Plus size={13}/> Add beat</button>}</div></details>;}
export function AudioAttachment({track,onRemove,disabled,role="Soundtrack",compact=false}) {
  const [url,setUrl]=useState("");
  const source=track?.blob,providedUrl=track?.previewUrl;
  useEffect(()=>{if(!source){setUrl("");return;}const next=URL.createObjectURL(source);setUrl(next);return()=>URL.revokeObjectURL(next);},[source]);
  if(!track)return null;
  const duration=audioDurationLabel(track.duration??track.duration_seconds);
  return <div className={"scc-audio-attachment"+(compact?" compact":"")}>
    <div className="scc-audio-file"><span className="scc-audio-mark">{role.toLowerCase().includes("voice")||role==="Narration"?<Mic size={16}/>:<Music2 size={16}/>}</span><div className="scc-audio-meta"><strong title={track.name}>{track.name}</strong><small>{role}{duration?" · "+duration:""}{" · "}{(track.blob?.size||track.size||0)<1048576?Math.max(1,Math.round((track.blob?.size||track.size||0)/1024))+" KB":((track.blob?.size||track.size||0)/1048576).toFixed(1)+" MB"}</small></div><span className="scc-audio-ready" title="Attached"><Check size={13}/></span>{onRemove&&<button type="button" className="scc-audio-remove" disabled={disabled} onClick={onRemove} aria-label={"Remove "+role.toLowerCase()}><X size={15}/></button>}</div>
    {!compact&&(url||providedUrl)&&<audio controls preload="metadata" src={url||providedUrl} aria-label={"Preview "+role.toLowerCase()}/>}
  </div>;
}
export function SoundtrackInput({track,onChange,disabled,onError,onEdit,canEdit,compact=false}) {
  const input=useRef(null),request=useRef(0),[busy,setBusy]=useState(false),[error,setError]=useState(""),[role,setRole]=useState(track?.role||"music");
  const chosenRole=track?.role||role;
  useEffect(()=>()=>{request.current++;},[]);
  const select=async e=>{const file=e.target.files?.[0];e.target.value="";if(!file)return;const id=++request.current;setBusy(true);setError("");try{const asset=await inspectAudioFile(file);if(id!==request.current)return;onChange({...asset,role:chosenRole});}catch(err){if(id!==request.current)return;setError(err.message||"Could not read audio.");onError?.(err.message);}finally{if(id===request.current)setBusy(false);}};
  return <div className={"scc-soundtrack"+(compact?" compact":"")}>
    {!compact&&<div className="scc-label"><span>Uploaded audio</span><HelpTip text="Music and narration are mixed after generation. They do not control a character’s voice or mouth movement. Native voice reference requires a verified model and backend."/></div>}
    {!compact&&<div className="scc-audio-role" role="group" aria-label="Audio role">{[["music","Music",Music2],["voice","Narration",Mic]].map(([value,label,Icon])=><button key={value} type="button" aria-pressed={chosenRole===value} className={chosenRole===value?"active":""} disabled={disabled||busy} onClick={()=>{setRole(value);if(track)onChange({...track,role:value});}}><Icon size={13}/>{label}</button>)}</div>}
    <input ref={input} type="file" accept={AUDIO_ACCEPT} style={{display:"none"}} disabled={disabled||busy} onChange={select}/>
    {track?<><AudioAttachment track={track} role={chosenRole==="voice"?"Narration":"Music"} disabled={disabled||busy} onRemove={()=>{request.current++;setBusy(false);setError("");onChange(null);}} compact={compact}/>{!compact&&<div className="scc-audio-actions"><button type="button" className="scc-add" disabled={disabled||busy} onClick={()=>input.current?.click()}>{busy?<Loader2 size={13} className="scc-spin"/>:<Upload size={13}/>} Replace</button>{canEdit&&<button type="button" className="scc-add scc-audio-mix" disabled={disabled||busy} onClick={onEdit}>Mix audio <ArrowRight size={13}/></button>}</div>}{compact&&canEdit&&<button type="button" className="scc-add scc-audio-mix" disabled={disabled||busy} onClick={onEdit}>Mix <ArrowRight size={13}/></button>}</>:<button type="button" className="scc-add scc-audio-add" disabled={disabled||busy} onClick={()=>input.current?.click()}>{busy?<Loader2 size={15} className="scc-spin"/>:<Music2 size={15}/>} {busy?"Reading audio…":"Add audio"}{!compact&&<Plus size={13}/>}</button>}
    {error&&<p role="alert" className="scc-error">{error}</p>}
    {!compact&&track&&<span className="scc-audio-status">{chosenRole==="voice"?"Narration overlay · not lip sync":"Music overlay"}{!canEdit?" · after generation":""}</span>}
  </div>;
}
