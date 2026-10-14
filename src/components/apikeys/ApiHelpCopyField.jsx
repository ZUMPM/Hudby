import { Copy, Check } from "lucide-react";

export default function ApiHelpCopyField({ label, text, copied, onCopy }) {
  return (
    <div>
      <div className="hudby-muted mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]">{label}</div>
      <div className="hudby-surface-2 flex min-w-0 items-start gap-2 rounded-lg px-2.5 py-2">
        <code className="hudby-mono hudby-text min-w-0 flex-1 break-all text-[11px] leading-relaxed">{text}</code>
        <button type="button" onClick={onCopy} aria-label={`Copy ${label.toLowerCase()}`} title={copied ? "Copied" : `Copy ${label.toLowerCase()}`}
          className="hudby-muted hover:hudby-text flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[rgb(var(--hudby-surface-3-rgb))]">
          {copied ? <Check size={13} className="settings-accent-text" /> : <Copy size={13} />}
        </button>
      </div>
    </div>
  );
}