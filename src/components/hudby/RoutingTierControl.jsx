import { SlidersHorizontal } from "lucide-react";

const TIERS = [
  { value: "low", label: "Low", hint: "Lower-cost models" },
  { value: "medium", label: "Med", hint: "Balances cost and capability" },
  { value: "high", label: "High", hint: "Favours more capable models" },
];

export default function RoutingTierControl({ modelId, value = "low", onChange, disabled = false }) {
  if (modelId !== "openrouter/auto" && modelId !== "openrouter/auto-code") return null;
  const active = TIERS.find((tier) => tier.value === value) || TIERS[0];
  return (
    <div className="group relative flex shrink-0 items-center gap-1 rounded-lg border px-1 py-1"
      style={{ borderColor: "var(--hudby-border, rgba(148,163,184,.18))", background: "var(--hudby-surface-2, rgba(148,163,184,.06))" }}
      title={active.hint}>
      <SlidersHorizontal size={11} className="hudby-muted ml-0.5 shrink-0" />
      <div className="flex items-center gap-0.5" role="group" aria-label="Intelligence and cost tier">
        {TIERS.map((tier) => {
          const selected = value === tier.value;
          return <button key={tier.value} type="button" disabled={disabled} onClick={() => onChange?.(tier.value)}
            aria-pressed={selected} title={tier.hint}
            className="rounded-md px-1.5 py-1 text-[9px] font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-50"
            style={selected ? { color: "rgb(var(--hudby-accent-rgb))", background: "rgba(var(--hudby-accent-rgb),.13)", boxShadow: "inset 0 0 0 1px rgba(var(--hudby-accent-rgb),.16)" } : { color: "var(--hudby-muted, #9292a0)" }}>
            {tier.label}
          </button>;
        })}
      </div>
    </div>
  );
}
