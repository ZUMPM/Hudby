import {useEffect,useState} from "react";
import {Clapperboard,ArrowRight,Check,Plus,ChevronDown,ChevronUp,Play,Trash2,Maximize2,Settings2} from "lucide-react";
import {createScenePlan,planSceneDurations,sceneTotal,nextSceneDuration,changeSceneDuration,PROJECT_SECONDS_LIMIT} from "@/lib/creativeScenePlan";
import {HelpTip} from "./StudioCreativeControls";
import "./ScenePlanner.css";

export default function ScenePlanner({supported,currentDuration,scenes,onScenes,selected,onSelect,disabled,generations=[],priceForScene,onView,requestedLength,onOpenChange=null,forceOpen=false}){
 const max=Math.max(0,...supported);
 const [target,setTarget]=useState(null),[committedTarget,setCommittedTarget]=useState(null),[script,setScript]=useState(""),[open,setOpen]=useState(false),[expanded,setExpanded]=useState(null),[configure,setConfigure]=useState(false);
 const actual=sceneTotal(scenes),targetValue=target===null?Math.min(PROJECT_SECONDS_LIMIT,max*2||Number(currentDuration)||10):Number(target);
 const durations=planSceneDurations(targetValue,supported),remaining=(committedTarget??targetValue)-actual;
 const planning=!scenes.length||configure;
 const appendDuration=nextSceneDuration(scenes,supported,committedTarget??targetValue);
 const costs=(planning?durations||[]:scenes.map(s=>s.seconds)).map(d=>priceForScene?.(d));
 const estimate=costs.length&&costs.every(Number.isFinite)?costs.reduce((a,b)=>a+b,0):null;
 const nearest=!durations&&target!==null&&Number.isInteger(targetValue)&&targetValue>0&&targetValue<=PROJECT_SECONDS_LIMIT
   ?Array.from({length:PROJECT_SECONDS_LIMIT},(_,i)=>i+1).filter(n=>n>max&&planSceneDurations(n,supported)).sort((a,b)=>Math.abs(a-targetValue)-Math.abs(b-targetValue)||a-b)[0]:null;
 useEffect(()=>{if(requestedLength){setTarget(String(requestedLength.seconds));setOpen(true);setConfigure(true);if(scenes.length)setScript(scenes.map(s=>s.prompt).join("\n\n"));}},[requestedLength]);
 const make=()=>{if(!durations)return;if(scenes.length&&!window.confirm("Replace the current scene plan? Generated clips remain in Library."))return;const next=createScenePlan(targetValue,supported,script);if(next){setTarget(String(targetValue));setCommittedTarget(targetValue);onScenes(next);setExpanded(next[0]?.id);setConfigure(false);}};
 const move=(i,delta)=>{const next=[...scenes],j=i+delta;if(j<0||j>=next.length)return;[next[i],next[j]]=[next[j],next[i]];onScenes(next);};
 const patch=(scene,seconds)=>{const next=changeSceneDuration(scenes,scene.id,seconds,supported);if(next!==scenes){setCommittedTarget(sceneTotal(next));setTarget(String(sceneTotal(next)));onScenes(next);}};
 const add=()=>{if(!appendDuration)return;const id=crypto.randomUUID();const next=[...scenes,{id,seconds:appendDuration,prompt:"",generationId:null}];setCommittedTarget(sceneTotal(next));onScenes(next);setExpanded(id);};
 const remove=scene=>{if((scene.prompt.trim()||scene.generationId)&&!window.confirm("Remove this scene? Generated clips remain in Library."))return;const next=scenes.filter(s=>s.id!==scene.id);setCommittedTarget(sceneTotal(next));onScenes(next);if(expanded===scene.id)setExpanded(null);};
 const toggleSetup=()=>{if(!configure){setTarget(String(actual));setScript(scenes.map(s=>s.prompt).join("\n\n"));}setConfigure(!configure);};
 if(!max&&!scenes.length)return null;
 return <details className="scp scp-simple" open={forceOpen||open} onToggle={e=>{if(!forceOpen)setOpen(e.currentTarget.open);onOpenChange?.(e.currentTarget.open);}}>
 <summary><Clapperboard size={15}/><strong>Scenes</strong><span>{scenes.length?scenes.length+" · "+actual+"s":"Plan longer video"}</span><ChevronDown className="scp-chevron" size={13}/></summary>
 <div className="scp-body">
 {planning&&<div className="scp-setup">
 <div className="scp-label"><label htmlFor="scp-total">Total video length</label><HelpTip text="Choose a total length and split it into model-supported clips. Generate scenes individually using the main Generate button."/></div>
 <div className="scp-length"><input id="scp-total" type="number" min="1" max={PROJECT_SECONDS_LIMIT} step="1" value={target===null?targetValue:target} disabled={disabled} onChange={e=>setTarget(e.target.value)} aria-label="Total video length"/><span>seconds</span></div>
 <div className="scp-plan-hint">{durations?<span>{durations.length} {durations.length===1?"scene":"scenes"} · max {max}s each</span>:<span>Unsupported length{nearest?"":" · adjust seconds"}</span>}{nearest&&<button type="button" disabled={disabled} onClick={()=>setTarget(String(nearest))}>Use {nearest}s</button>}</div>
 <textarea rows={3} maxLength={8000} value={script} onChange={e=>setScript(e.target.value)} disabled={disabled} placeholder="Script or outline (optional)" aria-label="Project script"/>
 <div className="scp-setup-actions"><button type="button" className="scp-action scp-primary" disabled={disabled||!durations} onClick={make}>{scenes.length?"Update scenes":"Create scenes"} <ArrowRight size={13}/></button>{scenes.length>0&&<button type="button" className="scp-action" onClick={()=>{setTarget(committedTarget===null?null:String(committedTarget));setConfigure(false);}}>Cancel</button>}</div>
 </div>}
 {scenes.length>0&&!planning&&<>
 <div className="scp-overview"><div className="scp-label"><strong>{actual}s total</strong><button type="button" className="scp-adjust" disabled={disabled} onClick={toggleSetup} title="Change target length or script"><Settings2 size={13}/> Edit plan</button></div><div className="scp-meter">{scenes.map((s,i)=><button key={s.id} type="button" style={{flexGrow:s.seconds}} className={selected===s.id||expanded===s.id?"active":""} onClick={()=>setExpanded(expanded===s.id?null:s.id)} title={"Scene "+(i+1)+" · "+s.seconds+"s"} aria-label={"Expand scene "+(i+1)}>{i+1}</button>)}</div>{remaining>0&&<small>{remaining}s left to target</small>}</div>
 <div className="scp-list">{scenes.map((scene,i)=>{const status=generations.find(g=>g.id===scene.generationId)?.status,valid=supported.includes(scene.seconds),isOpen=expanded===scene.id,done=["completed","completed_settlement_pending"].includes(status);return <article className={"scp-scene"+(selected===scene.id?" active":"")} key={scene.id}><header><button type="button" className="scp-scene-title" aria-expanded={isOpen} onClick={()=>setExpanded(isOpen?null:scene.id)}><span className="scp-index">{done?<Check size={12}/>:i+1}</span><strong>Scene</strong><ChevronDown className={isOpen?"scp-rotated":""} size={12}/></button><button type="button" className="scp-duration" aria-label={"Change scene "+(i+1)+" duration"} onClick={()=>setExpanded(isOpen?null:scene.id)}>{scene.seconds}s</button><button type="button" className="scp-icon" disabled={disabled} onClick={()=>remove(scene)} title="Remove scene" aria-label={"Remove scene "+(i+1)}><Trash2 size={13}/></button></header>
 {!isOpen&&<button type="button" className="scp-preview" onClick={()=>setExpanded(scene.id)}>{scene.prompt||"Add a prompt…"}</button>}
 {isOpen&&<><div className="scp-duration-options" role="group" aria-label="Clip duration">{supported.map(d=><button type="button" key={d} aria-pressed={scene.seconds===d} disabled={disabled||actual-scene.seconds+d>PROJECT_SECONDS_LIMIT} onClick={()=>patch(scene,d)}>{d}s</button>)}</div><textarea aria-label={"Scene "+(i+1)+" prompt"} rows={3} maxLength={4000} value={scene.prompt} disabled={disabled} onChange={e=>onScenes(scenes.map(s=>s.id===scene.id?{...s,prompt:e.target.value,generationId:null}:s))} placeholder="What happens in this scene?"/><div className="scp-tools"><button type="button" title="Maximum duration" disabled={disabled||!max||scene.seconds===max||actual-scene.seconds+max>PROJECT_SECONDS_LIMIT} onClick={()=>patch(scene,max)}><Maximize2 size={12}/> Max</button><button type="button" disabled={disabled||i===0} onClick={()=>move(i,-1)} aria-label="Move earlier" title="Move earlier"><ChevronUp size={14}/></button><button type="button" disabled={disabled||i===scenes.length-1} onClick={()=>move(i,1)} aria-label="Move later" title="Move later"><ChevronDown size={14}/></button></div></>}
 {(isOpen||done||selected===scene.id)&&<div className="scp-scene-actions"><button type="button" className="scp-action" disabled={disabled||!valid||!scene.prompt.trim()} onClick={()=>{setExpanded(scene.id);onSelect(scene);}}>{selected===scene.id?<Check size={12}/>:<ArrowRight size={12}/>} {selected===scene.id?"Reload scene":done?"Regenerate":"Use scene"}</button>{done&&onView&&<button type="button" className="scp-action" disabled={disabled} onClick={()=>onView(scene)}><Play size={12}/> View</button>}</div>}{status&&!done&&<small>{status.replaceAll("_"," ")}</small>}{!valid&&<small>Choose a supported duration.</small>}</article>})}</div>
 <button type="button" className="scp-action scp-add" disabled={disabled||!appendDuration} onClick={add}><Plus size={14}/> Add scene {appendDuration?" · "+appendDuration+"s":""}</button>
 </>}
 {estimate!==null&&<div className="scp-estimate"><span>Estimate at current settings</span><strong>{estimate.toFixed(2)} credits</strong></div>}
 </div></details>;
}
