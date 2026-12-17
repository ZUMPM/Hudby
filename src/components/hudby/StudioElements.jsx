import { HelpTip } from "./StudioCreativeControls";
import { useEffect, useState } from "react";
import { Plus, Upload, Images, Loader2, Trash2, RefreshCw, Check, X } from "lucide-react";
import { ELEMENT_TYPES, saveCreativeElement, listCreativeElements, deleteCreativeElement } from "@/lib/creativeElements";
import "./StudioIntuitiveWorkspace.css";
export function ElementSaveForm({getSource=null,defaultName="",defaultType="Character",lockType=false,onSaved,onCancel}){
 const [name,setName]=useState(defaultName.slice(0,80)),[type,setType]=useState(defaultType),[description,setDescription]=useState(""),[file,setFile]=useState(null),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const save=async e=>{
  e.preventDefault();if(busy||!name.trim()||(!file&&!getSource))return;
  setBusy(true);setError("");
  try{
   const blob=file||(await getSource())?.blob;
   const record=await saveCreativeElement({name,type,description,blob});
   onSaved(record);
  }catch(e){setError(e.message||"Could not save element.");}finally{setBusy(false);}
 };
 return <form className="si-element-form" onSubmit={save}>
 <div className="si-help-heading si-element-intro"><strong>{lockType?"Save character":"Save reference"}</strong><HelpTip text="Save a private reference you can reuse in Image and Video Studio. A compatible reference copy is stored separately from temporary generations."/></div>
 {!getSource&&<label className="si-element-upload"><Upload size={17}/><span>{file?file.name:"Choose a reference image"}</span><input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={e=>{const f=e.target.files?.[0];setFile(f||null);if(f&&!name.trim())setName(f.name.replace(/\.[^.]+$/,"").slice(0,80));}}/></label>}
 <label>Name<input required value={name} maxLength={80} onChange={e=>setName(e.target.value)} placeholder="e.g. Emily" disabled={busy}/></label>
 {!lockType&&<label>Type<select value={type} onChange={e=>setType(e.target.value)} disabled={busy}>{ELEMENT_TYPES.map(t=><option key={t}>{t}</option>)}</select></label>}
 <label>Description (optional)<textarea rows={3} maxLength={1000} value={description} onChange={e=>setDescription(e.target.value)} placeholder="Appearance, product details or visual direction…" disabled={busy}/></label>
 {error&&<p className="scc-error" role="alert">{error}</p>}
 <div className="si-element-form-actions"><button type="button" onClick={onCancel} disabled={busy}>Cancel</button><button type="submit" className="si-element-primary" disabled={busy||!name.trim()||(!file&&!getSource)}>{busy?<Loader2 size={14} className="animate-spin"/>:<Check size={14}/>} {busy?"Saving…":lockType?"Save character":"Save element"}</button></div>
 </form>;
}
export default function ElementLibraryPanel({search=""}){
 const [items,setItems]=useState([]),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0),[error,setError]=useState(""),[creating,setCreating]=useState(false),[deleting,setDeleting]=useState(null),[detail,setDetail]=useState(null);
 useEffect(()=>{let active=true;setLoading(true);setError("");listCreativeElements().then(data=>{if(active)setItems(data);}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[revision]);
 const visible=items.filter(x=>(x.name+" "+x.type+" "+x.description).toLowerCase().includes(search.trim().toLowerCase()));
 const remove=async item=>{if(!window.confirm("Delete "+item.name+" from your Elements? Existing generations will not be affected."))return;setDeleting(item.id);setError("");try{await deleteCreativeElement(item.id);setItems(old=>old.filter(x=>x.id!==item.id));setDetail(null);}catch(e){setError(e.message||"Could not delete element.");}finally{setDeleting(null);}};
 return <section className="si-elements-library">
 <header><div><h2>My Elements</h2><p>Characters, products, places and visual references. Attach these from either Studio's reference library.</p></div><div><button type="button" className="si-element-secondary" onClick={()=>setRevision(x=>x+1)} disabled={loading} aria-label="Refresh elements"><RefreshCw size={15}/></button><button type="button" className="si-element-primary" onClick={()=>{setCreating(!creating);setDetail(null);}}><Plus size={15}/> New element</button></div></header>
 {creating&&<div className="si-element-form-shell"><ElementSaveForm onCancel={()=>setCreating(false)} onSaved={()=>{setCreating(false);setRevision(x=>x+1);}}/></div>}
 {error&&<p className="scc-error" role="alert">{error}</p>}
 {loading?<div className="si-element-empty"><Loader2 size={18} className="animate-spin"/> Loading Elements…</div>:!visible.length?<div className="si-element-empty"><Images size={26}/><strong>{search?"No matching elements":"Create your first element"}</strong><span>Save an image here, or choose Save element in Image Studio.</span></div>:<div className="si-element-grid">{visible.map(item=><article key={item.id}><button type="button" className="si-element-card" onClick={()=>setDetail(item)}>{item.url?<img src={item.url} alt="" loading="lazy" referrerPolicy="no-referrer"/>:<div className="si-element-art"><Images size={26}/></div>}<div><strong>{item.name}</strong><small>{item.type}</small></div></button></article>)}</div>}
 {detail&&<div className="si-element-detail" aria-label={detail.name}><header><strong>{detail.name}</strong><button type="button" onClick={()=>setDetail(null)} aria-label="Close element"><X size={16}/></button></header>{detail.url&&<img src={detail.url} alt={detail.name} referrerPolicy="no-referrer"/>}<p>{detail.type}{detail.description?" · "+detail.description:""}</p><button type="button" className="si-element-secondary" disabled={deleting===detail.id} onClick={()=>remove(detail)}><Trash2 size={14}/> Delete element</button></div>}
 </section>;
}

export function StudioCharacterGallery({onAttach,canAttach=false,busy=false,unavailableReason="",onSwitch=null,getCurrentSource=null}) {
 const [items,setItems]=useState([]),[loading,setLoading]=useState(true),[revision,setRevision]=useState(0),[query,setQuery]=useState(""),[selected,setSelected]=useState(null),[creating,setCreating]=useState(""),[error,setError]=useState("");
 useEffect(()=>{let live=true;setLoading(true);setError("");listCreativeElements().then(rows=>{if(live)setItems(rows.filter(row=>row.type==="Character"));}).catch(err=>{if(live){setItems([]);setError(err.message||"Could not load characters.");}}).finally(()=>{if(live)setLoading(false);});return()=>{live=false;};},[revision]);
 const visible=items.filter(x=>(x.name+" "+(x.description||"")).toLowerCase().includes(query.trim().toLowerCase()));
 const current=visible.find(x=>x.id===selected);
 return <div className="si-character-gallery">
 <div className="si-help-heading si-character-intro"><span>Saved portraits</span><HelpTip text="Reuse a private portrait across generations. Consistency depends on the model and prompt."/></div>
 {creating?<ElementSaveForm lockType defaultName={creating==="current"?"My character":""} getSource={creating==="current"?getCurrentSource:null} onSaved={record=>{setCreating("");setSelected(record.id);setRevision(v=>v+1);}} onCancel={()=>setCreating("")}/>:<>
 <div className="si-character-actions"><button type="button" className="si-element-primary" disabled={busy} onClick={()=>setCreating("upload")}><Plus size={15}/> New character</button>{getCurrentSource&&<button type="button" className="si-element-secondary" disabled={busy} onClick={()=>setCreating("current")}>Save current portrait</button>}<button type="button" className="si-element-secondary" disabled={busy||loading} onClick={()=>setRevision(v=>v+1)} aria-label="Refresh characters"><RefreshCw size={14}/></button></div>
 <input className="si-character-search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search your characters" aria-label="Search characters"/>
 {error&&<p role="alert" className="scc-error">{error}</p>}
 {loading?<div className="si-element-empty"><Loader2 size={18} className="animate-spin"/> Loading characters…</div>:!visible.length?<div className="si-element-empty"><Images size={24}/><strong>{query?"No matching characters":"Your character collection"}</strong><span>{query?"Try a different name.":"Upload a portrait or save a generated character to use again."}</span></div>:<div className="si-character-grid">{visible.map(item=><button key={item.id} type="button" className={"si-character-card"+(selected===item.id?" active":"")} aria-pressed={selected===item.id} disabled={busy} onClick={()=>setSelected(item.id)}><div>{item.url?<img src={item.url} alt="" loading="lazy" referrerPolicy="no-referrer"/>:<Images size={24}/>} {selected===item.id&&<span><Check size={14}/></span>}</div><strong>{item.name}</strong></button>)}</div>}
 {current&&<div className="si-character-selection"><strong>{current.name}</strong>{current.description&&<p>{current.description}</p>}</div>}
 {!canAttach&&<p className="si-character-intro">{unavailableReason}</p>}
 {onSwitch&&!canAttach&&<button type="button" className="si-element-secondary" disabled={busy} onClick={onSwitch}>Switch to Image to Video</button>}
 <button type="button" className="si-element-primary si-character-attach" disabled={!current||!canAttach||busy||loading} onClick={()=>onAttach({type:"element",elementId:current.id,title:current.name,elementType:"Character"})}>{busy?<Loader2 size={14} className="animate-spin"/>:<Check size={14}/>} {busy?"Attaching…":"Use selected character"}</button>
 </>}
 </div>;
}
