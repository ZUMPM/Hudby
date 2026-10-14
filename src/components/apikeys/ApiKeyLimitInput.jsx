import { Infinity as InfinityIcon } from "lucide-react";

export default function ApiKeyLimitInput({ icon: Icon, label, unit, value, onChange, presets, hint }) {
  return (
    <div className="min-w-0">
      <div className="hudby-muted mb-1.5 flex items-center gap-1.5 text-[11.5px] font-medium"><Icon size={12} />{label}</div>
      <div className="hudby-surface-2 settings-divider flex items-center rounded-xl border px-3 focus-within:border-[rgba(var(--hudby-accent-rgb),0.5)]">
        <span className="hudby-muted text-[13px]">$</span>
        <input type="number" min="0" step="1" value={value} aria-label={label} placeholder="0"
          onChange={event => onChange(Math.max(0, parseFloat(event.target.value) || 0))}
          className="hudby-text min-w-0 flex-1 bg-transparent px-1.5 py-2.5 text-[13px] focus:outline-none" />
        <span className="hudby-muted shrink-0 text-[10.5px]">{unit}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {presets.map(preset => (
          <button key={preset} type="button" onClick={() => onChange(preset)} aria-pressed={value === preset}
            className={`rounded-md border px-1.5 py-1 text-[10.5px] transition-colors ${value === preset ? "hudby-surface-3 hudby-border hudby-text-bright" : "border-transparent hudby-muted hover:hudby-text hover:bg-[rgb(var(--hudby-surface-2-rgb))]"}`}>
            {preset === 0 ? <span className="flex items-center gap-0.5"><InfinityIcon size={10} />Unlimited</span> : `$${preset}`}
          </button>
        ))}
      </div>
      <p className="hudby-muted mt-1.5 text-[11px] leading-relaxed">{hint}</p>
    </div>
  );
}