import {useState} from "react";
import {Clapperboard, ArrowRight, Check, Plus, Clock3} from "lucide-react";
import {createScenePlan,planSceneDurations} from "@/lib/creativeScenePlan";
import {HelpTip} from "./StudioCreativeControls";
import "./ScenePlanner.css";
export default function ScenePlanner({supported,currentDuration,scenes,onScenes,selected,onSelect,disabled,generations=[]}){
 const max=Math.max(0,...supported),[total,setTotal]=useState("30"),[script,setScript]=useState("");
 const durations=planSceneDurations(Number(total),supported);
 const make=()=>{const next=createScenePlan(Number(total),supported,script);if(next)onScenes(next);};
 if(!max)return null;
 return <details className="scp"><summary><Clapperboard size={14}/> Scene planner <span>{scenes.length?scenes.length+" scenes":"Optional"}</span></summary><div className="scp-body">
 <div className="scp-label"><span>Total project length</span><HelpTip text="Plan several clips using the model's supported durations. Each scene is generated separately using the normal credit estimate. This does not automatically submit jobs or combine clips."/></div>
 <div className="scp-length"><input type="number" min="1" max="180" step="1" value={total} disabled={disabled} onChange={e=>setTotal(e.target.value)} aria-label="Total project duration"/><span>seconds</span></div>
 <small>Max {max}s per scene · {durations?durations.length+" clip"+(durations.length===1?"":"s"):"Choose a supported total"}</small>
 <label className="scp-label" htmlFor="scp-script">Script / outline</label><textarea id="scp-script" rows={3} maxLength={8000} value={script} onChange={e=>setScript(e.target.value)} disabled={disabled} placeholder="Separate scenes with blank lines…"/>
 <button type="button" className="scp-action" disabled={disabled||!durations} onClick={()=>{if(scenes.length&&!window.confirm("Replace the current scene plan? Generated videos will remain in Library."))return;make();}}><Plus size={13}/> {scenes.length?"Rebuild scene plan":"Create scene plan"}</button>
 {scenes.map((scene,i)=>{const status=generations.find(g=>g.id===scene.generationId)?.status;const valid=supported.includes(scene.seconds);return <article className={"scp-scene"+(selected===scene.id?" active":"")} key={scene.id}><header><strong>Scene {i+1}</strong><span><Clock3 size={11}/> {scene.seconds}s</span></header><textarea aria-label={"Scene "+(i+1)+" prompt"} rows={2} maxLength={4000} value={scene.prompt} disabled={disabled} onChange={e=>onScenes(scenes.map(s=>s.id===scene.id?{...s,prompt:e.target.value}:s))} placeholder="Describe this shot…"/><button type="button" className="scp-action" disabled={disabled||!valid||!scene.prompt.trim()} onClick={()=>onSelect(scene)}>{status==="completed"?<Check size={12}/>:<ArrowRight size={12}/>} {selected===scene.id?"Load again":status==="completed"?"Regenerate scene":"Load scene"}</button>{status&&<small>{status}</small>}{!valid&&<small>Duration unavailable for current model</small>}</article>})}
 </div></details>;
}
