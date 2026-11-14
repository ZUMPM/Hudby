import { Infinity as InfinityIcon } from "lucide-react";

export default function ApiKeyLimitInput({ icon: Icon, label, unit, value, onChange, presets, hint }) {
  return (
    <div className="min-w-0">
      <div className="hudby-muted mb-1.5 flex items-center gap-1.5 text-[11.5px] font-medium"><Icon size={12} />{label}</div>
      <div className="api-soft-inset box-border flex w-full min-w-0 items-center gap-1.5 overflow-hidden rounded-xl border px-3">
        <span className="hudby-muted shrink-0 text-[13px]">$</span>
        <input type="number" min="0" step="1" value={value} aria-label={label} placeholder="0"
          onChange={event => onChange(Math.max(0, parseFloat(event.target.value) || 0))}
          className="hudby-text block box-border w-full min-w-0 flex-1 appearance-none border-0 !bg-transparent px-0 py-2.5 text-[13px] shadow-none outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
        <span className="hudby-muted shrink-0 whitespace-nowrap text-[10.5px]">{unit}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap gap-1">
        {presets.map(preset => (
          <button key={preset} type="button" onClick={() => onChange(preset)} aria-pressed={value === preset}
            className={`rounded-md border px-1.5 py-1 text-[10.5px] transition-colors ${value === preset ? "api-choice-active" : "border-transparent hudby-muted hover:hudby-text hover:bg-[rgb(var(--hudby-surface-2-rgb))]"}`}>
            {preset === 0 ? <span className="flex items-center gap-0.5"><InfinityIcon size={10} />Unlimited</span> : `$${preset}`}
          </button>
        ))}
      </div>
      <p className="hudby-muted mt-1.5 text-[11px] leading-relaxed">{hint}</p>
    </div>
  );
}