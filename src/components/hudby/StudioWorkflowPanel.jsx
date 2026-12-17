import { useState } from "react";
import { ChevronDown, Search, LibraryBig, Plus, Check, Layers, Sparkles } from "lucide-react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import "./ModelPicker.css";

export const IMAGE_CREATE_PRESETS = [
  ["Design & layout", [["Editorial", "editorial layout, clear visual hierarchy, generous negative space"], ["Social graphic", "social media graphic, bold focal point, readable composition"], ["Poster", "poster design, strong typography hierarchy, balanced layout"], ["Product campaign", "commercial campaign, premium product styling, controlled studio lighting"]]],
  ["Visual direction", [["Minimal", "minimalist design, restrained palette"], ["Cinematic", "cinematic lighting, filmic color palette"], ["Illustration", "refined illustration, expressive shapes, cohesive palette"], ["Photographic", "natural photographic detail, realistic lighting"]]],
];
export const IMAGE_EDIT_PRESETS = [["Edit direction", [["Clean background", "simplify the background while preserving the subject"], ["Color balance", "refine color balance and natural contrast"], ["Restore detail", "improve visible clarity while preserving original identity"], ["Editorial finish", "apply a refined editorial color treatment"]]]];
export const VIDEO_CREATE_PRESETS = [
  ["Scene direction", [["Product reveal", "slow product reveal, deliberate camera movement, premium studio lighting"], ["Establishing shot", "wide establishing shot, coherent spatial layout"], ["Detail shot", "close-up detail shot, shallow depth of field"], ["Story sequence", "clear opening action, continuous movement, natural ending"]]],
  ["Visual direction", [["Cinematic", "cinematic framing, filmic color, controlled highlights"], ["Documentary", "natural documentary framing, realistic movement"], ["Commercial", "polished commercial lighting, clean composition"], ["Atmospheric", "soft atmospheric lighting, gradual camera movement"]]],
];
export const VIDEO_EDIT_PRESETS = [["Edit direction", [["Preserve motion", "preserve the source motion and timing"], ["Color grade", "refine color balance and cinematic contrast"], ["Natural finish", "natural tones and consistent lighting"], ["Style treatment", "consistent stylized visual treatment throughout the clip"]]]];

export default function StudioWorkflowPanel({ groups, value, disabled, onSelect, presets, onPreset, onLibrary }) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const selected = groups.flatMap((group) => group.tools).find((tool) => tool.id === value);
  const query = search.trim().toLowerCase();
  const filtered = groups.map((group) => ({ ...group, tools: group.tools.filter((tool) => (tool.label + " " + tool.description + " " + group.label).toLowerCase().includes(query)) })).filter((group) => group.tools.length);
  const [expanded,setExpanded]=useState(false);
  return <div className="tl" style={{padding:12,display:"flex",flexDirection:"column",gap:16}}>
    <div className="hudby-model-picker">
      <div className="tgh"><span>Workflow</span></div>
      <Popover open={open} onOpenChange={v=>{setOpen(v);setSearch("");}}>
        <PopoverTrigger asChild><button type="button" className="hudby-model-picker__trigger" disabled={disabled}><span className="hudby-model-picker__identity"><span className="hudby-model-picker__mark"><Layers size={16}/></span><span className="hudby-model-picker__copy"><span className="hudby-model-picker__name">{selected?.label||"Choose workflow"}</span><span className="hudby-model-picker__subtitle">Change tool</span></span></span><ChevronDown size={14} className="hudby-model-picker__chevron"/></button></PopoverTrigger>
        <PopoverContent align="start" sideOffset={8} className="hudby-model-picker__panel" style={{width:"min(340px,calc(100vw - 24px))",zIndex:100}}>
          <div className="hudby-model-picker__search"><Search size={14}/><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search workflows" aria-label="Search workflows"/></div>
          <div className="hudby-model-picker__list" style={{maxHeight:"min(400px,55vh)"}}>{filtered.map(group=><div className="hudby-model-picker__group" key={group.workspace||group.id}><div className="hudby-model-picker__group-label">{group.label}</div>{group.tools.map(tool=><button type="button" key={tool.id} className={"hudby-model-picker__option"+(value===tool.id?" is-selected":"")} disabled={disabled||tool.enabled===false} style={tool.enabled===false?{opacity:.45}:undefined} title={tool.disabledReason||tool.description} onClick={()=>{setOpen(false);if(tool.id!==value)onSelect(tool,group);}}><span className="hudby-model-picker__copy"><span className="hudby-model-picker__name">{tool.label}</span><span className="hudby-model-picker__subtitle" style={{whiteSpace:"normal"}}>{tool.description}</span></span>{value===tool.id&&<Check size={15} className="hudby-model-picker__check"/>}</button>)}</div>)}{!filtered.length&&<div className="hudby-model-picker__empty">No matching workflows.</div>}</div>
        </PopoverContent>
      </Popover>
      <p className="hudby-muted text-[11px] leading-relaxed mt-2">{selected?.description}</p>
    </div>
    <section><div className="tgh"><span>Creative workspace</span></div><button type="button" className="hudby-model-picker__trigger" onClick={onLibrary}><span className="hudby-model-picker__identity"><span className="hudby-model-picker__mark"><LibraryBig size={16}/></span><span className="hudby-model-picker__copy"><span className="hudby-model-picker__name">Library & editor</span><span className="hudby-model-picker__subtitle">Edit assets, save projects</span></span></span></button></section>
    {presets.length>0&&<section><button type="button" className="ce-preset-trigger w-full flex items-center justify-between text-[11px] hudby-muted py-2" aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}><span className="flex items-center gap-2"><Sparkles size={14}/> Prompt inspiration</span><ChevronDown size={13} style={{transform:expanded?"rotate(180deg)":undefined}}/></button>{expanded&&<div className="flex flex-col gap-3">{presets.map(([label,entries])=><div key={label}><div className="tgh"><span>{label}</span></div><div className="flex flex-wrap gap-1">{entries.map(([name,direction])=><button type="button" key={name} title={direction} disabled={disabled} onClick={()=>onPreset(direction)} className="hudby-border hudby-surface-2 rounded-md border px-2 py-1.5 text-[10px] flex items-center gap-1"><Plus size={10}/>{name}</button>)}</div></div>)}<p className="hudby-muted text-[10px]">Optional prompt guidance, not editing filters.</p></div>}</section>}
  </div>;
}
