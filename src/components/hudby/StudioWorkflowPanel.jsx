import { useState } from "react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { UserRound, ArrowLeft, ChevronRight, ChevronDown, Search, LibraryBig, Check, Layers, LayoutTemplate, Sparkles, Image as ImageIcon, Film, Scissors, SlidersHorizontal, Type, AudioLines, Crop, Palette, FolderOpen, ArrowUpRight, Upload } from "lucide-react";
import { CREATIVE_TEMPLATES } from "@/lib/creativeTemplates";
import "./ModelPicker.css";
import "./StudioWorkflowPanel.css";
import "./StudioIntuitiveWorkspace.css";
import GenerationStyleGallery from "./GenerationStyleGallery";

function DesignThumbnail({template:t}) {
  if(t.kind==="video")return <svg className="swp-template-art" viewBox="0 0 160 100" aria-hidden="true"><rect width="160" height="100" fill={t.background}/><circle cx="118" cy="32" r="15" fill={t.accent} opacity=".7"/><path d="M0 78L43 37 82 75 117 55 160 82V100H0Z" fill={t.accent} opacity=".22"/>{t.settings.letterbox>0&&<><rect width="160" height={t.settings.letterbox} fill="#050505"/><rect y={100-t.settings.letterbox} width="160" height={t.settings.letterbox} fill="#050505"/></>}{t.settings.caption&&<g><rect x="8" y={t.settings.captionPosition==="center"?42:73} width="144" height="13" rx="2" fill={t.settings.captionBackground||"#111"} opacity=".8"/><text x="80" y={t.settings.captionPosition==="center"?49:80} dominantBaseline="middle" textAnchor="middle" fontSize="7" fontWeight="600" fill={t.settings.captionColor||"#fff"}>{t.settings.caption}</text></g>}{t.settings.progressBar&&<rect y="97" width="105" height="3" fill={t.settings.progressColor}/>}<rect x="7" y="7" width="19" height="13" rx="3" fill="#000" opacity=".5"/><path d="M14 10L21 13.5 14 17Z" fill="#fff"/></svg>;
  const w=t.width,h=t.height;
  return <svg className="swp-template-art" viewBox={"0 0 "+w+" "+h} aria-hidden="true"><rect width={w} height={h} fill={t.background}/>{t.settings.layers.filter(l=>!l.hidden).map(l=>{const x=l.x*w/100,y=l.y*h/100,size=l.size*w/100;return l.type==="text"?<text key={l.id} x={x} y={y} fill={l.color} opacity={l.opacity/100} fontSize={size} fontFamily={l.font||"sans-serif"} fontWeight="600" textAnchor="middle" dominantBaseline="central">{l.text}</text>:l.type==="circle"?<circle key={l.id} cx={x} cy={y} r={size/2} fill={l.color} opacity={l.opacity/100}/>:<rect key={l.id} x={x-size/2} y={y-(Number.isFinite(l.height)?l.height*h/100:size*.65)/2} width={size} height={Number.isFinite(l.height)?l.height*h/100:size*.65} fill={l.color} opacity={l.opacity/100}/>;})}</svg>;
}
/** @type {Record<string, Array<[string,string,any,string]>>} */
const EDITORS = {
  image:[["Adjust","Crop & transform",Crop,"Resize the canvas, rotate and flip"],["Filters","Photo adjustments",Palette,"Color filters and adjustments"],["Layers","Text & layers",Layers,"Editable typography and shapes"]],
  video:[["Clip","Timeline editor",Scissors,"Trim, split and arrange clips"],["Color","Color grading",SlidersHorizontal,"Adjust light and color"],["Text","Titles & overlays",Type,"Add captions and graphics"],["Audio","Audio mixer",AudioLines,"Music, narration and sound levels"]],
};
export function TemplateGallery({kind,onSelect,disabled=false}) {
  const [category,setCategory]=useState("All");
  const [query,setQuery]=useState("");
  const all=CREATIVE_TEMPLATES.filter(t=>t.kind===kind);
  const categories=["All",...new Set(all.map(t=>t.category))];
  const visible=all.filter(t=>(category==="All"||t.category===category)&&(t.name+" "+t.category).toLowerCase().includes(query.trim().toLowerCase()));
  return <div className="swp-gallery"><label className="swp-search"><Search size={14}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find templates" aria-label="Search templates"/></label><div className="swp-categories">{categories.map(c=><button key={c} type="button" className={category===c?"active":""} onClick={()=>setCategory(c)}>{c}</button>)}</div><div className="swp-template-grid">{visible.map(t=><button type="button" className="swp-template" key={t.id} disabled={disabled} onClick={()=>onSelect(t)}><div className={"swp-thumb "+(kind==="video"?"is-video":"")} style={{background:t.background}}><DesignThumbnail template={t}/></div><span className="swp-template-name">{t.name}</span><span className="swp-template-meta">{t.category} · {t.ratio}</span></button>)}</div>{!visible.length&&<p className="swp-note">No templates match your search.</p>}</div>;
}
export function StudioToolSwitcher({groups,value,onSelect,disabled,toolIcons={},modelCounts={},loading=false}){
 const [open,setOpen]=useState(false),[query,setQuery]=useState("");
 const selected=groups.flatMap(g=>g.tools).find(t=>t.id===value);
 const visible=groups.map(g=>({...g,tools:g.tools.filter(t=>(t.label+" "+t.description).toLowerCase().includes(query.trim().toLowerCase()))})).filter(g=>g.tools.length);
 return <Popover open={open} onOpenChange={v=>{setOpen(v);setQuery("");}}><PopoverTrigger asChild><button type="button" className="swp-header-switch" disabled={disabled} aria-label="Switch workflow"><span>{selected?.label||"Choose tool"}</span><ChevronDown size={15}/></button></PopoverTrigger><PopoverContent align="start" sideOffset={8} className="hudby-model-picker__panel swp-switch-popover"><label className="swp-search"><Search size={14}/><input autoFocus value={query} onChange={e=>setQuery(e.target.value)} placeholder="Find a workflow" aria-label="Search workflows"/></label><div className="swp-switch-list">{visible.map(g=><section key={g.workspace||g.id}><h3>{g.label}</h3>{g.tools.map(t=>{const Icon=toolIcons[t.id]||Sparkles;return <button key={t.id} type="button" className={"swp-switch-option"+(t.id===value?" active":"")} disabled={disabled||t.enabled===false} onClick={()=>{setOpen(false);if(t.id!==value)onSelect(t,g);}}><Icon size={17}/><span><strong>{t.label}</strong><small>{t.description}</small></span>{t.id===value?<Check size={14}/>:!loading&&modelCounts[t.id]===0?<small title="No compatible model">Unavailable</small>:null}</button>})}</section>)}{!visible.length&&<p className="swp-note">No matching workflows.</p>}</div></PopoverContent></Popover>;
}
export default function StudioWorkflowPanel({groups,value,disabled,onSelect,onLibrary,kind,toolIcons={},modelCounts={},countsLoading=false,styleProps,onCharacters=null}) {
 const [panel,setPanel]=useState("home"),[search,setSearch]=useState("");
 const q=search.trim().toLowerCase();
 const voiceIds=new Set(["talking-photo","lip-sync","video-presenter"]);
 const sections=groups.flatMap(g=>{
  const id=g.workspace||g.id, primary=g.tools.filter(t=>kind!=="video"||!voiceIds.has(t.id)), voice=g.tools.filter(t=>kind==="video"&&voiceIds.has(t.id));
  const edit=String(g.label).toLowerCase()==="edit", analyze=String(g.label).toLowerCase()==="analyze";
  return [...(primary.length?[{id,group:g,label:edit?"AI Edit":g.label,desc:edit?"Change existing media":analyze?"Understand media":"Generate new media",Icon:edit?Sparkles:analyze?Search:kind==="video"?Film:ImageIcon,tools:primary}]:[]),...(voice.length?[{id:"voice",group:g,label:"Voice & character",desc:"Lip sync & narration",Icon:AudioLines,tools:voice}]:[])];
 });
 const selected=sections.flatMap(g=>g.tools).find(t=>t.id===value), current=sections.find(g=>g.id===panel);
 const visible=sections.map(g=>({...g,tools:g.tools.filter(t=>(t.label+" "+t.description).toLowerCase().includes(q))})).filter(g=>g.tools.length);
 const open=id=>{setPanel(id);setSearch("");};
 const row=(id,label,desc,Icon)=><button type="button" key={id} className="si-nav-row" title={desc} data-current={sections.some(g=>g.id===id&&g.tools.some(t=>t.id===value))?"true":"false"} onClick={()=>open(id)}><span className="si-nav-icon"><Icon size={17}/></span><span><strong>{label}</strong><small>{desc}</small></span><ChevronRight size={14}/></button>;
 const renderTool=(t,g)=>{const Icon=toolIcons[t.id]||Sparkles;return <button type="button" key={t.id} aria-pressed={value===t.id} className={"si-tool"+(value===t.id?" active":"")} disabled={disabled||t.enabled===false} onClick={()=>{if(t.id!==value)onSelect(t,g.group);}}><Icon size={17}/><span><strong>{t.label}</strong><small>{!countsLoading&&modelCounts[t.id]===0?"No compatible model":t.description}</small></span>{value===t.id?<Check size={14}/>:<ChevronRight size={13}/>}</button>;};
 const title=current?.label||({styles:"Styles",assets:"Your media",adjust:"Manual editing",templates:"Templates"}[panel])||"Workspace";
 return <div className="swp swp-refined si-workflow" data-view={panel}>
 <div className="si-panel-heading">{panel!=="home"&&<button type="button" className="si-back" onClick={()=>open("home")} aria-label="Back to workspace"><ArrowLeft size={16}/></button>}<div><strong>{title}</strong>{panel==="home"&&<small>Image & video tools</small>}</div></div>
 {(panel==="home"||current)&&<label className="swp-search"><Search size={14}/><input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Find a tool" aria-label="Search tools"/></label>}
 <div className="swp-scroll">
 {panel==="home"&&!q&&<><button type="button" className="si-current" disabled={!selected} onClick={()=>{const g=sections.find(x=>x.tools.some(t=>t.id===value));if(g)open(g.id);}}><span><small>Current workflow</small><strong>{selected?.label||"Choose a workflow"}</strong></span><ChevronRight size={14}/></button><div className="si-group-label">Workflows</div><div className="si-nav-list">{sections.map(g=>row(g.id,g.label,g.desc,g.Icon))}</div><div className="si-divider"/><div className="si-group-label">Creative assets & tools</div><div className="si-nav-list">{row("styles","Styles","Visual inspiration",Palette)}{onCharacters&&<button type="button" className="si-nav-row" disabled={disabled} onClick={onCharacters}><span className="si-nav-icon"><UserRound size={17}/></span><span><strong>Characters</strong><small>Saved portraits</small></span><ChevronRight size={14}/></button>}{row("assets","Your media","Uploads & projects",LibraryBig)}{row("templates","Templates","Start with a layout",LayoutTemplate)}{row("adjust","Manual editing","Crop, trim & adjust",SlidersHorizontal)}</div></>}
 {((q&&(panel==="home"||current))||current&&!q)&&<div className="si-tool-list">{(q?visible:visible.filter(g=>g.id===panel)).map(g=><section key={g.id}>{q&&<h3 className="si-group-label">{g.label}</h3>}{g.tools.map(t=>renderTool(t,g))}</section>)}{!visible.length&&<p className="swp-note">No matching tools.</p>}</div>}
 {panel==="styles"&&(styleProps?<GenerationStyleGallery {...styleProps} disabled={disabled||styleProps.disabled}/>:<p className="swp-note">Choose a generation tool to use styles.</p>)}
 {panel==="assets"&&<div className="si-tool-list">{[["Browse media",LibraryBig,{media:kind,edit:kind==="image"?"Adjust":"Clip",browse:true}],["Import media",Upload,{media:kind,edit:kind==="image"?"Adjust":"Clip"}],["Saved projects",FolderOpen,{media:kind,edit:kind==="image"?"Adjust":"Clip",browse:true,projects:true}]].map(([label,Icon,options])=><button type="button" key={label} className="si-tool" disabled={disabled} onClick={()=>onLibrary(options)}><Icon size={16}/><span><strong>{label}</strong></span><ArrowUpRight size={13}/></button>)}</div>}
 {panel==="templates"&&<TemplateGallery kind={kind} disabled={disabled} onSelect={t=>onLibrary({media:kind,template:t.id})}/>}
 {panel==="adjust"&&<div className="si-tool-list">{EDITORS[kind].map(([tool,label,Icon,desc])=><button key={tool} type="button" className="si-tool" disabled={disabled} onClick={()=>onLibrary({media:kind,edit:tool})}><Icon size={16}/><span><strong>{label}</strong><small>{desc}</small></span><ArrowUpRight size={13}/></button>)}</div>}
 </div><footer className="swp-footer"><button type="button" onClick={()=>onLibrary({media:kind})} disabled={disabled}><LibraryBig size={15}/> Open Library <ArrowUpRight size={12}/></button></footer></div>;
}
