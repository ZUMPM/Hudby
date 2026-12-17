import { useState } from "react";
import { ChevronDown, Search, LibraryBig, Plus, Check } from "lucide-react";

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
  return <div className="tl" style={{ padding: 10, display: "flex", flexDirection: "column", gap: 14 }}>
    <div>
      <div className="tgh"><span>Workflow</span></div>
      <button type="button" className="ti on" style={{ width: "100%", justifyContent: "space-between" }} aria-expanded={open} disabled={disabled} onClick={() => { setOpen(!open); setSearch(""); }}><span className="n">{selected?.label || "Choose a workflow"}</span><ChevronDown size={15} /></button>
      {open && <div className="hudby-border hudby-surface-2 rounded-lg border mt-2 p-1">
        <label className="srch"><Search size={14}/><input autoFocus value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search workflows" aria-label="Search workflows" onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}/></label>
        <div style={{ maxHeight: 270, overflowY: "auto" }}>{filtered.map((group) => <section key={group.workspace || group.id}><div className="tgh"><span>{group.label}</span></div>{group.tools.map((tool) => <button key={tool.id} type="button" className={"ti " + (value === tool.id ? "on" : "")} disabled={disabled || tool.enabled === false} title={tool.disabledReason || tool.description} onClick={() => { setOpen(false); setSearch(""); if (tool.id !== value) onSelect(tool, group); }}><span className="n">{tool.label}</span>{value === tool.id && <Check size={13}/>}</button>)}</section>)}{!filtered.length && <div className="none">No matching workflows.</div>}</div>
      </div>}
      <p className="hudby-muted text-[11px] leading-relaxed mt-2">{selected?.description}</p>
    </div>
    {presets.map(([label, entries]) => <section key={label}><div className="tgh"><span>{label}</span></div><div className="flex flex-col gap-1">{entries.map(([name, direction]) => <button key={name} type="button" className="ti" title={direction} disabled={disabled} onClick={() => onPreset(direction)}><Plus size={13}/><span className="n">{name}</span></button>)}</div></section>)}
    {presets.length > 0 && <p className="hudby-muted text-[10px] leading-relaxed">Presets add creative direction to your prompt. Your selected model controls the output.</p>}
    <section><div className="tgh"><span>Workspace assets</span></div><button type="button" className="ti" onClick={onLibrary}><LibraryBig size={16}/><span className="n">Open Library</span></button></section>
  </div>;
}
