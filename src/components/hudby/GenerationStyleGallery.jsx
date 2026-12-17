import {useState} from "react";
import {Check, X, Plus, Search, Sparkles, Image as ImageIcon} from "lucide-react";
import {GENERATION_STYLES,getStyle,styleDirection} from "@/lib/generationStyles";
import {HelpTip} from "./StudioCreativeControls";
import "./GenerationStyleGallery.css";

function StylePreview({style,className=""}) {
 const index=GENERATION_STYLES.findIndex(s=>s.id===style.id);
 const x=(index%4)*100/3,y=Math.floor(index/4)*50;
 return <span aria-hidden="true" className={"gsg-preview "+className} style={{backgroundImage:`url(/studio-styles/gallery.avif), url(${style.preview})`,backgroundPosition:`${x}% ${y}%, center`}}/>;
}
export function SelectedStyle({value,custom,onClear,disabled}){
 const style=getStyle(value);
 if(!style&&value!=="custom")return null;
 return <div className="gsg-chip"><span className="gsg-chip-preview">{style?<StylePreview style={style}/>:<Sparkles size={14}/>}</span><span><small>Style</small><strong>{style?.label||"Custom"}</strong></span><button type="button" disabled={disabled} onClick={onClear} aria-label="Remove style"><X size={13}/></button></div>;
}
export default function GenerationStyleGallery({value,custom="",onChange,onCustom,disabled=false,onCreateReference}){
 const [category,setCategory]=useState("All"),[query,setQuery]=useState(""),[customOpen,setCustomOpen]=useState(value==="custom");
 const categories=["All","Photo","Film","Illustration","3D"];
 const filtered=GENERATION_STYLES.filter(s=>(category==="All"||s.category===category)&&(s.label+" "+s.category).toLowerCase().includes(query.toLowerCase().trim()));
 return <div className="gsg"><div className="gsg-heading"><span>Generation styles</span><HelpTip text="Styles guide the selected AI model. The sample images are generated examples, not guaranteed outputs. Selecting a style guides the model."/></div>
 <label className="gsg-search"><Search size={13}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a style" aria-label="Find style"/></label>
 <div className="gsg-categories">{categories.map(c=><button key={c} type="button" className={c===category?"active":""} onClick={()=>setCategory(c)}>{c}</button>)}</div>
 <div className="gsg-grid">{category==="All"&&!query.trim()&&<button type="button" className={"gsg-card"+(!value?" active":"")} disabled={disabled} aria-pressed={!value} onClick={()=>onChange("")}><span className="gsg-auto"><Sparkles size={21}/></span><span className="gsg-name">Auto {!value&&<Check size={12}/>}</span></button>}{filtered.map(s=><button key={s.id} type="button" className={"gsg-card"+(s.id===value?" active":"")} aria-pressed={s.id===value} disabled={disabled} onClick={()=>onChange(s.id)}><StylePreview style={s}/><span className="gsg-name">{s.label}{s.id===value&&<Check size={12}/>}</span></button>)}</div>
 {!filtered.length&&<p className="gsg-empty">No matching styles.</p>}
 <button type="button" className="gsg-custom" disabled={disabled} onClick={()=>setCustomOpen(v=>!v)}><Plus size={14}/> Custom style <span>{customOpen?"−":"+"}</span></button>
 {customOpen&&<div className="gsg-custom-body"><textarea rows={3} maxLength={400} value={custom} disabled={disabled} placeholder="Describe your own aesthetic…" aria-label="Custom style description" onChange={e=>onCustom(e.target.value)}/><button type="button" className="gsg-custom" disabled={disabled||!custom.trim()} onClick={()=>onChange("custom")}>{value==="custom"?<Check size={13}/>:<Sparkles size={13}/>} {value==="custom"?"Selected":"Use custom style"}</button>{onCreateReference&&<button type="button" className="gsg-custom" disabled={disabled||!custom.trim()} onClick={()=>onCreateReference(custom)}><ImageIcon size={14}/> Create reference image</button>}</div>}
 </div>;
}
