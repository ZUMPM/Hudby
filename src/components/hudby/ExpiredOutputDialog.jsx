import { useEffect } from "react";
import { AlertTriangle, Check, Copy, X } from "lucide-react";
import { toast } from "sonner";

const DETAIL_FIELDS = [
  ["resolution", "Resolution"],
  ["aspect_ratio", "Aspect ratio"],
  ["duration", "Duration"],
  ["quality", "Quality"],
  ["output_format", "Format"],
  ["voice", "Voice"],
  ["language", "Language"],
  ["speed", "Speed"],
  ["tool", "Workflow"],
  ["generate_audio", "Generated audio"],
  ["seed", "Seed"],
  ["frame_count", "Frames"],
  ["voice_id", "Voice ID"],
];

export default function ExpiredOutputDialog({ generation, mediaType = "media", modelName, providerName, onClose }) {
  useEffect(() => {
    if (!generation) return undefined;
    const onKeyDown = (event) => {
      if (event.key === "Escape") onClose?.();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [generation, onClose]);

  if (!generation) return null;

  const prompt = String(generation.prompt || "");
  const model = String(modelName || generation.actual_model || generation.model || "Model unavailable");
  const provider = String(providerName || generation.provider || generation.provider_slug || String(generation.actual_model || generation.model || "").split("/")[0] || "Provider unavailable");
  const settings = generation.settings && typeof generation.settings === "object" ? generation.settings : {};
  const details = DETAIL_FIELDS
    .map(([key, label]) => [label, settings[key]])
    .filter(([, value]) => value !== undefined && value !== null && value !== "")
    .map(([label, value]) => [label, typeof value === "boolean" ? (value ? "On" : "Off") : String(value)]);

  const copyPrompt = async () => {
    if (!prompt) return;
    try {
      await navigator.clipboard.writeText(prompt);
      toast.success("Prompt copied.");
    } catch {
      toast.error("Could not copy the prompt.");
    }
  };

  return (
    <div className="studio-expired-overlay" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose?.();
    }}>
      <section className="studio-expired-dialog" role="dialog" aria-modal="true" aria-labelledby="studio-expired-title">
        <button type="button" className="studio-expired-close" onClick={onClose} aria-label="Close expired output message"><X size={17} /></button>
        <div className="studio-expired-status"><AlertTriangle size={14} /> EXPIRED</div>
        <h2 id="studio-expired-title">This {mediaType} has expired</h2>
        <p className="studio-expired-description">The temporary file is no longer available, but you can reuse the original prompt and settings to create it again.</p>
        <div className="studio-expired-meta">
          <div><span>Model</span><strong title={model}>{model}</strong></div>
          <div><span>Provider</span><strong>{provider}</strong></div>
          {generation.created_at && <div><span>Created</span><strong>{new Date(generation.created_at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}</strong></div>}
          {details.map(([label, value]) => <div key={label}><span>{label}</span><strong>{value}</strong></div>)}
        </div>
        <div className="studio-expired-prompt">
          <div className="studio-expired-prompt__heading"><span>Original prompt</span><button type="button" onClick={copyPrompt} disabled={!prompt}><Copy size={13} /> Copy prompt</button></div>
          <p>{prompt || "No prompt was saved for this generation."}</p>
        </div>
        <div className="studio-expired-footer"><span>You can paste this prompt into a new generation.</span><button type="button" className="studio-expired-done" onClick={onClose}><Check size={14} /> Got it</button></div>
      </section>
    </div>
  );
}
