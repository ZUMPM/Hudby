import {Loader2, RefreshCw, Sparkles, AlertCircle} from "lucide-react";
import "./EditorGenerationSettings.css";
export default function EditorGenerationSettings({
  toolLabel, models=[], modelId="", onModelChange, onRetry, loading=false, busy=false,
  sourceLabel="", estimate=null, estimateNote="", actionLabel="Generate", onGenerate,
  status="", statusError="", children, canGenerate=true, issue=""
}) {
  const selected=models.find(m=>m.id===modelId);
  return <div className="ce-inline-generation" aria-label="AI generation settings">
    <div className="ce-inline-heading"><strong>{toolLabel}</strong><span>Model & credits</span></div>
    <label className="ce-inline-field"><span>AI model</span><select aria-label="AI generation model" disabled={busy||loading||!models.length} value={selected?.id||""} onChange={e=>onModelChange(e.target.value)}>
      {!models.length&&<option value="">No compatible models</option>}
      {models.map(m=><option key={m.id} value={m.id}>{m.name||m.id}</option>)}
    </select></label>
    {!models.length&&<button type="button" className="ce-inline-retry" onClick={onRetry} disabled={loading||busy}><RefreshCw size={13}/> Reload verified models</button>}
    {sourceLabel&&<div className="ce-inline-source"><span>Source</span><strong title={sourceLabel}>{sourceLabel}</strong></div>}
    {children}
    <div className="ce-inline-cost"><span>{estimate===null?"Credit estimate":"Estimated credits"}</span><strong>{estimate===null?"Usage-based":new Intl.NumberFormat("en-US",{minimumFractionDigits:2,maximumFractionDigits:2}).format(estimate)}</strong></div>
    {estimateNote&&<p className="ce-inline-note">{estimateNote}</p>}
    {issue&&<p role="status" className="ce-inline-warning"><AlertCircle size={13}/>{issue}</p>}
    <button type="button" className="ce-inline-submit" onClick={onGenerate} disabled={busy||loading||!selected||!canGenerate}>
      {busy?<Loader2 size={15} className="animate-spin"/>:<Sparkles size={15}/>}
      {busy?"Preparing generation…":actionLabel}
    </button>
    {status&&<div className={"ce-inline-job"+(statusError?" is-error":"")} role="status">{statusError?<AlertCircle size={14}/>:<Loader2 size={14} className={status.toLowerCase().includes("generat")?"animate-spin":""}/>}<span>{statusError||status}</span></div>}
  </div>;
}
