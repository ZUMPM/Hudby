import { ArrowLeft, ChevronRight, Clapperboard, AudioLines, SlidersHorizontal, Sparkles, Images, Upload, Settings2 } from "lucide-react";
import "./StudioIntuitiveWorkspace.css";
const icons={scenes:Clapperboard,sound:AudioLines,advanced:SlidersHorizontal,direction:Sparkles,references:Images};
export function StudioInspectorNav({value,onChange,options=[]}) {
 const current=options.find(o=>o.id===value);
 if(value!=="main")return <div className="si-inspector-heading"><button type="button" className="si-back" onClick={()=>onChange("main")} aria-label="Back to settings"><ArrowLeft size={16}/></button><div><strong>{current?.label||"Settings"}</strong><small>{current?.description||"Return to generation settings"}</small></div></div>;
 return options.length>0?<div className="si-inspector-links"><div className="si-group-label">Explore settings</div>{options.map(o=>{const Icon=icons[o.id]||Settings2;return <button type="button" key={o.id} className="si-inspector-link" disabled={o.disabled} onClick={()=>onChange(o.id)}><Icon size={16}/><span><strong>{o.label}</strong><small>{o.description}</small></span><ChevronRight size={13}/></button>})}</div>:null;
}
export function StudioComposerActions({onUpload,onLibrary,onSettings,onScenes=null,onSound=null,disabled=false}) {
 return <div className="si-composer-actions" aria-label="Prompt shortcuts">
 {onUpload&&<button type="button" disabled={disabled} onClick={onUpload}><Upload size={14}/> Upload</button>}
 {onLibrary&&<button type="button" disabled={disabled} onClick={onLibrary}><Images size={14}/> Library</button>}
 {onScenes&&<button type="button" disabled={disabled} onClick={onScenes}><Clapperboard size={14}/> Scenes</button>}
 {onSound&&<button type="button" disabled={disabled} onClick={onSound}><AudioLines size={14}/> Sound</button>}
 <button type="button" onClick={onSettings} className="si-settings-shortcut" disabled={disabled}><Settings2 size={14}/> Settings</button>
 </div>;
}
