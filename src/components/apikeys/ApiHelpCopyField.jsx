import { Copy, Check } from "lucide-react";

export default function ApiHelpCopyField({ label, text, copied, onCopy }) {
  return (
    <div>
      <div className="hudby-muted mb-1.5 text-[11.5px] font-medium">{label}</div>
      <div className="hudby-surface-2 settings-divider flex min-w-0 items-start gap-2 rounded-xl border px-3 py-2.5">
        <code className="hudby-mono hudby-text min-w-0 flex-1 break-all text-[11px] leading-relaxed">{text}</code>
        <button type="button" onClick={onCopy} aria-label={`Copy ${label.toLowerCase()}`} title={copied ? "Copied" : `Copy ${label.toLowerCase()}`}
          className="hudby-muted hover:hudby-text flex h-6 w-6 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]">
          {copied ? <Check size={13} className="settings-accent-text" /> : <Copy size={13} />}
        </button>
      </div>
    </div>
  );
}