import { HelpTip } from "./StudioCreativeControls";
import {useEffect,useState} from "react";
import {Clapperboard,ArrowRight,Check,Plus,ChevronDown,ChevronUp,Play,Trash2,Settings2,Film,Loader2,Download} from "lucide-react";
import {createScenePlan,planStoryDurations,sceneTotal,nextSceneDuration,changeSceneDuration,reconcileScenePlan,PROJECT_SECONDS_LIMIT} from "@/lib/creativeScenePlan";
import "./ScenePlanner.css";

const readyStatus=["completed","completed_settlement_pending"];
const pendingStatus=["submitting","queued","pending","processing","in_progress","submission_unknown"];
const isReady=g=>Boolean(g&&readyStatus.includes(g.status)&&!g.settings?.output_expired&&(!g.expires_at||Date.parse(g.expires_at)>Date.now())&&(!g.settings?.expires_at||Date.parse(g.settings.expires_at)>Date.now()));
export default function ScenePlanner({supported,currentDuration,scenes,onScenes,selected,onSelect,disabled,generations=[],priceForScene,onView,requestedLength,onOpenChange=null,forceOpen=false,onGenerateAll=null,batchBusy=false,batchLabel="",onStop=null,batchReason="",batchError="",onAssemble=null,assembling=false,assemblyProgress="",onCancelAssembly=null,onDownload=null,onEditMovie=null,onEditStory=null,assemblyError=""}) {
 const max=Math.max(0,...supported),actual=sceneTotal(scenes);
 const [target,setTarget]=useState(null),[script,setScript]=useState(""),[open,setOpen]=useState(false),[expanded,setExpanded]=useState(null),[configure,setConfigure]=useState(false);
 const planning=!scenes.length||configure;
 const targetValue=target===null?Math.min(PROJECT_SECONDS_LIMIT,(Number(currentDuration)||max||5)*3):Number(target);
 const durations=planStoryDurations(targetValue,supported,script);
 const generationFor=s=>generations.find(g=>g.id===s.generationId);
 const completed=scenes.filter(s=>isReady(generationFor(s))).length;
 const pending=scenes.filter(s=>pendingStatus.includes(generationFor(s)?.status)).length;
 const unsubmitted=scenes.filter(s=>!s.generationId);
 const remainingCosts=unsubmitted.map(s=>priceForScene?.(s.seconds));
 const estimate=remainingCosts.length&&remainingCosts.every(Number.isFinite)?remainingCosts.reduce((a,b)=>a+b,0):null;
 const reserveEstimate=estimate===null?null:remainingCosts.reduce((sum,cost)=>sum+Math.ceil(cost*125)/100,0);
 const appendDuration=nextSceneDuration(scenes,supported,actual+(Number(currentDuration)||max));
 const nearest=planning&&!durations&&targetValue>0&&targetValue<=PROJECT_SECONDS_LIMIT?Array.from({length:PROJECT_SECONDS_LIMIT},(_,i)=>i+1).filter(n=>planStoryDurations(n,supported,script)).sort((a,b)=>Math.abs(a-targetValue)-Math.abs(b-targetValue))[0]:null;
 useEffect(()=>{if(requestedLength){setTarget(String(requestedLength.seconds));setOpen(true);setConfigure(true);if(scenes.length)setScript(scenes.map(s=>s.prompt).join("\n\n"));}},[requestedLength]);
 const make=()=>{if(!durations||pending)return;const created=createScenePlan(targetValue,supported,script);if(!created)return;const next=reconcileScenePlan(scenes,created);const dropped=scenes.filter(old=>old.generationId&&!next.some(s=>s.id===old.id)).length;if(dropped&&!window.confirm("This changes "+dropped+" generated "+(dropped===1?"scene":"scenes")+". Previous clips stay in Library. Continue?"))return;onScenes(next);setExpanded(next.find(s=>!s.prompt.trim())?.id||null);setConfigure(false);};
 const move=(i,delta)=>{const next=[...scenes],j=i+delta;if(j<0||j>=next.length)return;[next[i],next[j]]=[next[j],next[i]];onScenes(next);};
 const patch=(scene,seconds)=>{if(scene.seconds!==seconds&&scene.generationId&&!window.confirm("Change this scene length? Its old clip will remain in Library."))return;onScenes(changeSceneDuration(scenes,scene.id,seconds,supported));};
 const add=()=>{if(!appendDuration)return;const id=crypto.randomUUID();onScenes([...scenes,{id,seconds:appendDuration,prompt:"",generationId:null}]);setExpanded(id);};
 const remove=scene=>{if((scene.prompt.trim()||scene.generationId)&&!window.confirm("Remove this scene? Generated clips remain in Library."))return;onScenes(scenes.filter(s=>s.id!==scene.id));if(expanded===scene.id)setExpanded(null);};
 const editPlan=()=>{setTarget(String(actual));setScript(scenes.map(s=>s.prompt).join("\n\n"));setConfigure(true);};
 const batchReady=Boolean(onGenerateAll&&unsubmitted.length&&unsubmitted.every(s=>s.prompt.trim()&&supported.includes(s.seconds))&&estimate!==null&&!batchReason);
 if(!max&&!scenes.length)return <div className="si-scene-unavailable">Choose a model and output settings to plan a story.</div>;
 return <details className="scp scp-simple scp-story" open={forceOpen||open} onToggle={e=>{if(!forceOpen)setOpen(e.currentTarget.open);onOpenChange?.(e.currentTarget.open);}}>
 <summary><Clapperboard size={15}/><strong>Storyboard</strong><span>{scenes.length?actual+"s":"Create a story"}</span><ChevronDown size={13}/></summary>
 <div className="scp-body">
 {planning?<div className="scp-setup si-story-setup">
 <div className="si-help-heading"><label htmlFor="scp-story">Your storyline</label><HelpTip text="Use one paragraph per scene, or write an outline and split it into clips."/></div>
 <textarea id="scp-story" rows={5} maxLength={8000} value={script} onChange={e=>setScript(e.target.value)} disabled={disabled} placeholder={"A dog arrives at his first day of work.\n\nHe accidentally destroys the office.\n\nHis boss sends him home."}/>
 <div className="si-story-length"><div className="si-help-heading"><label htmlFor="scp-total">Total duration</label><HelpTip text="The complete story length, split into compatible scene durations."/></div><div className="scp-length"><input id="scp-total" type="number" min="1" max={PROJECT_SECONDS_LIMIT} step="1" value={target===null?targetValue:target} disabled={disabled} onChange={e=>setTarget(e.target.value)}/><span>sec</span></div></div>
 <div className="scp-plan-hint">{durations?<span>{durations.length} {durations.length===1?"scene":"scenes"} · {targetValue}s total</span>:<span>Choose a compatible length or fewer paragraphs.</span>}{nearest&&<button type="button" disabled={disabled} onClick={()=>setTarget(String(nearest))}>Use {nearest}s</button>}</div>
 <div className="scp-setup-actions"><button type="button" className="scp-action scp-primary" disabled={disabled||pending>0||!durations} onClick={make}>{scenes.length?"Update storyboard":"Create storyboard"} <ArrowRight size={13}/></button>{scenes.length>0&&<button type="button" className="scp-action" onClick={()=>setConfigure(false)}>Cancel</button>}</div>
 </div>:<>
 <div className="si-story-overview"><div><small>Storyboard</small><strong>{actual}<span>s</span></strong><small>{scenes.length} scenes · {completed} ready{pending?" · "+pending+" generating":""}</small></div><button type="button" className="scp-adjust" disabled={disabled||pending>0} onClick={editPlan} aria-label="Edit storyline"><Settings2 size={15}/> Edit story</button></div>
 <div className="si-story-generate" data-batch-active={batchBusy||assembling?"true":"false"}>
 {batchError&&<p role="alert" className="si-story-error">{batchError}</p>}
 {assemblyError&&<p role="alert" className="si-story-error">Could not automatically join the clips: {assemblyError} You can try opening the full story again.</p>}
 {batchBusy?<><p><Loader2 className="animate-spin" size={14}/> {batchLabel}</p><button type="button" className="scp-action" onClick={onStop}>Stop submitting more scenes</button></>:unsubmitted.length>0?<>{estimate!==null&&<div className="scp-estimate"><span className="si-cost-label">Remaining scenes <HelpTip text="Each clip is submitted and charged independently after you approve the combined estimate."/></span><strong>{estimate.toFixed(2)} credits</strong></div>}{reserveEstimate!==null&&<p className="scp-reserve-note">About {reserveEstimate.toFixed(2)} credits should be available to cover temporary reservations for the remaining scenes. Final charges are settled separately.</p>}{!batchReason&&<button type="button" className="scp-action scp-primary" disabled={disabled||!batchReady} onClick={()=>onGenerateAll(unsubmitted)}><Film size={15}/> Generate {unsubmitted.length===scenes.length?"story":"remaining scenes"}</button>}{(batchReason||!batchReady)&&<p className="si-story-note">{batchReason||"Write each scene and choose supported durations."}</p>}</>:<p className="si-story-note">{pending?"Your scenes are generating.":"Preview your clips or regenerate scenes that need attention."}</p>}
 {completed===scenes.length&&scenes.length>0&&onAssemble&&!onDownload&&<><button type="button" className="scp-action scp-primary" disabled={disabled||assembling} onClick={onAssemble}><Film size={15}/> {assembling?assemblyProgress:"Join scenes & open editor"}</button>{assembling&&<button type="button" className="scp-action" onClick={onCancelAssembly}>Cancel assembly</button>}</>}{onDownload&&<div className="scp-scene-actions"><button type="button" className="scp-action" onClick={onDownload}><Download size={14}/> Download</button><button type="button" className="scp-action" onClick={onEditMovie}>Open editor <ArrowRight size={13}/></button></div>}
 </div>
 <div className="scp-meter" aria-label="Scene timeline">{scenes.map((s,i)=><button key={s.id} type="button" style={{flexGrow:s.seconds}} className={selected===s.id||expanded===s.id?"active":isReady(generationFor(s))?"ready":""} onClick={()=>setExpanded(expanded===s.id?null:s.id)} title={"Scene "+(i+1)+" · "+s.seconds+"s"}>{i+1}</button>)}</div>
 <div className="scp-list">{scenes.map((scene,i)=>{
 const g=generationFor(scene),done=isReady(g),running=pendingStatus.includes(g?.status),valid=supported.includes(scene.seconds),isOpen=expanded===scene.id;
 const status=done?"Ready":running?"Generating":scene.generationId?"Needs attention":scene.prompt.trim()?"Draft":"Empty";
 return <article className={"scp-scene"+(selected===scene.id?" active":"")} key={scene.id}>
 <header><button type="button" className="scp-scene-title" aria-expanded={isOpen} onClick={()=>setExpanded(isOpen?null:scene.id)}><span className="scp-index">{done?<Check size={12}/>:i+1}</span><strong>Scene {i+1}</strong><ChevronDown className={isOpen?"scp-rotated":""} size={12}/></button>
 <select className="si-scene-duration" aria-label={"Duration of scene "+(i+1)} value={scene.seconds} disabled={disabled||running} onChange={e=>patch(scene,Number(e.target.value))}>{!valid&&<option value={scene.seconds} disabled>{scene.seconds}s (unsupported)</option>}{supported.map(d=><option key={d} value={d} disabled={actual-scene.seconds+d>PROJECT_SECONDS_LIMIT}>{d}s</option>)}</select><button type="button" className="scp-icon" disabled={disabled||running} onClick={()=>remove(scene)} title="Remove scene" aria-label={"Remove scene "+(i+1)}><Trash2 size={13}/></button></header>
 {isOpen?<textarea aria-label={"Scene "+(i+1)+" prompt"} rows={3} maxLength={4000} value={scene.prompt} disabled={disabled||running} onChange={e=>{if(scene.generationId&&!window.confirm("Edit this generated scene? Its previous clip stays in Library."))return;onScenes(scenes.map(s=>s.id===scene.id?{...s,prompt:e.target.value,generationId:null}:s));}} placeholder="Describe the action, setting and characters…"/>:<button type="button" className="scp-preview" onClick={()=>setExpanded(scene.id)}>{scene.prompt||"Write this scene…"}</button>}
 <div className="si-scene-foot"><span className={"si-scene-status"+(done?" ready":"")}>{running&&<Loader2 size={12} className="animate-spin"/>}{status}</span>{!valid&&<small>Choose a supported duration</small>}{isOpen&&<><button type="button" className="scp-icon" disabled={disabled||i===0||running} onClick={()=>move(i,-1)} aria-label="Move earlier"><ChevronUp size={14}/></button><button type="button" className="scp-icon" disabled={disabled||i===scenes.length-1||running} onClick={()=>move(i,1)} aria-label="Move later"><ChevronDown size={14}/></button></>}</div>
 {(isOpen||done||selected===scene.id||scene.generationId&&!running)&&<div className="scp-scene-actions"><button type="button" className="scp-action" disabled={disabled||running||!valid||!scene.prompt.trim()} onClick={()=>onSelect(scene)}>{selected===scene.id?"Editing prompt":done?"Regenerate scene":scene.generationId?"Retry scene":"Edit prompt"} <ArrowRight size={12}/></button>{done&&onView&&<button type="button" className="scp-action" disabled={disabled} onClick={()=>onView(scene)}><Play size={12}/> Preview scene</button>}{done&&onEditStory&&<button type="button" className="scp-action scp-scene-edit" disabled={disabled||assembling||completed!==scenes.length} title={completed!==scenes.length?"Finish all scenes to open the complete movie":"Open all scenes in the editor, starting at this scene"} onClick={()=>onEditStory(i)}><Film size={12}/> Edit full story</button>}</div>}
 </article>;
 })}</div>
 <button type="button" className="scp-action scp-add" disabled={disabled||!appendDuration} onClick={add}><Plus size={14}/> Add scene</button>

 </>}
 </div></details>;
}
