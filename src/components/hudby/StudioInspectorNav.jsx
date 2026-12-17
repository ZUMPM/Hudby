import { HelpTip } from "./StudioCreativeControls";
import { ArrowLeft, ChevronRight, Clapperboard, AudioLines, SlidersHorizontal, Sparkles, Images, Upload, Settings2, UserRound, Mic } from "lucide-react";
import "./StudioIntuitiveWorkspace.css";
const icons={scenes:Clapperboard,sound:AudioLines,advanced:SlidersHorizontal,direction:Sparkles,references:Images,characters:UserRound,voice:Mic,performance:SlidersHorizontal};
export function StudioInspectorNav({value,onChange,options=[],headingOnly=false,linksOnly=false}) {
 const current=options.find(o=>o.id===value);
 if(value!=="main")return linksOnly?null:<div className="si-inspector-heading"><button type="button" className="si-back" onClick={()=>onChange("main")} aria-label="Back to settings"><ArrowLeft size={16}/></button><div><strong>{current?.label||"Settings"}</strong></div>{current?.description&&<HelpTip text={current.description}/>}</div>;
 if(headingOnly)return null;
 return options.length>0?<div className="si-inspector-links si-inspector-list"><div className="si-group-label si-help-heading">Creative tools <HelpTip text="Open a tool to change its settings. Use the back arrow to return to generation settings."/></div>{options.map(o=>{const Icon=icons[o.id]||Settings2;return <button type="button" key={o.id} className="si-inspector-link" title={o.description} aria-label={o.label+". "+o.description} disabled={o.disabled} onClick={()=>onChange(o.id)}><Icon size={16}/><span><strong>{o.label}</strong>{(o.id==="scenes"&&o.description.includes("clips")||o.id==="voice"&&o.description==="Narration attached")&&<small>{o.description}</small>}</span><ChevronRight size={13}/></button>})}</div>:null;
}
export function StudioComposerActions({onUpload,onLibrary,onSettings,onScenes=null,onSound=null,onCharacters=null,sceneLabel="Scenes",activePanel="main",disabled=false}) {
 return <div className="si-composer-actions" aria-label="Prompt shortcuts">
 {onUpload&&<button type="button" disabled={disabled} onClick={onUpload}><Upload size={14}/> Upload</button>}
 {onLibrary&&<button type="button" aria-pressed={activePanel==="references"} disabled={disabled} onClick={onLibrary}><Images size={14}/> Library</button>}
 {onCharacters&&<button type="button" aria-pressed={activePanel==="characters"} disabled={disabled} onClick={onCharacters}><UserRound size={14}/> Characters</button>}
 {onScenes&&<button type="button" aria-pressed={activePanel==="scenes"} disabled={disabled} onClick={onScenes}><Clapperboard size={14}/> {sceneLabel}</button>}
 {onSound&&<button type="button" aria-pressed={activePanel==="sound"||activePanel==="voice"} disabled={disabled} onClick={onSound}><AudioLines size={14}/> Sound</button>}
 <button type="button" onClick={onSettings} className="si-settings-shortcut" title="Generation settings" aria-label="Generation settings" disabled={disabled}><Settings2 size={15}/> <span>Settings</span></button>
 </div>;
}
