import { Copy, Check } from "lucide-react";

export default function ApiHelpRequest({ example, copied, onCopy }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <span className="hudby-muted text-[11.5px] font-medium">Example request</span>
        <button type="button" onClick={onCopy} aria-label="Copy example request" className="hudby-muted hover:hudby-text inline-flex items-center gap-1 text-[11px]">
          {copied ? <Check size={12} /> : <Copy size={12} />}{copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="hudby-mono hudby-text hudby-surface-2 settings-divider min-w-0 whitespace-pre-wrap break-all rounded-xl border p-3 text-[11px] leading-relaxed">{example}</pre>
    </div>
  );
}