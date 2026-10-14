import { Copy, Check } from "lucide-react";

export default function ApiHelpRequest({ example, copied, onCopy }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="hudby-muted text-[10px] font-semibold uppercase tracking-[0.08em]">Example request</span>
        <button type="button" onClick={onCopy} aria-label="Copy example request" className="hudby-muted hover:hudby-text inline-flex items-center gap-1 text-[11px]">
          {copied ? <Check size={12} /> : <Copy size={12} />}{copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="hudby-mono hudby-text hudby-surface-2 min-w-0 whitespace-pre-wrap break-all rounded-lg p-2.5 text-[10.5px] leading-relaxed">{example}</pre>
    </div>
  );
}