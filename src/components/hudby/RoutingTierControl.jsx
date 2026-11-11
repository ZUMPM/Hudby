import { Info } from "lucide-react";

const TIERS = [
  { value: "low", label: "Low", hint: "Prioritizes lower-cost models." },
  { value: "medium", label: "Med", hint: "Balances cost and capability." },
  { value: "high", label: "High", hint: "Prioritizes more capable models; costs may be higher." },
];

export default function RoutingTierControl({ modelId, value = "low", onChange, disabled = false }) {
  if (modelId !== "openrouter/auto" && modelId !== "openrouter/auto-code") return null;

  const active = TIERS.find((tier) => tier.value === value) || TIERS[0];

  return (
    <div className="flex shrink-0 items-center gap-1.5">
      <span className="select-none text-[10px] font-medium tracking-wide" style={{ color: "var(--hudby-muted, #9292a0)" }}>
        Cost
      </span>

      <div
        className="flex items-center gap-0.5 rounded-lg border p-0.5"
        style={{
          borderColor: "var(--hudby-border, rgba(148,163,184,.18))",
          background: "var(--hudby-surface-2, rgba(148,163,184,.06))",
        }}
        role="group"
        aria-label="Model cost preference"
      >
        {TIERS.map((tier) => {
          const selected = active.value === tier.value;
          return (
            <button
              key={tier.value}
              type="button"
              disabled={disabled}
              onClick={() => onChange?.(tier.value)}
              aria-pressed={selected}
              title={tier.hint}
              className="min-w-[29px] rounded-md px-1.5 py-1 text-[9px] font-semibold leading-none transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50"
              style={selected
                ? {
                    color: "rgb(var(--hudby-accent-rgb))",
                    background: "rgba(var(--hudby-accent-rgb),.14)",
                    boxShadow: "inset 0 0 0 1px rgba(var(--hudby-accent-rgb),.2)",
                  }
                : { color: "var(--hudby-muted, #9292a0)" }}
            >
              {tier.label}
            </button>
          );
        })}
      </div>

      <span className="group/tier-info relative flex items-center">
        <button
          type="button"
          aria-label="About model cost preference"
          className="flex h-5 w-5 items-center justify-center rounded-full transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--hudby-accent-rgb))] dark:hover:bg-white/10"
        >
          <Info size={12} strokeWidth={1.8} className="hudby-muted" />
        </button>
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full right-0 z-50 mb-2 w-52 rounded-lg border px-3 py-2 text-left text-[11px] font-normal leading-relaxed opacity-0 shadow-xl transition-opacity duration-150 group-hover/tier-info:opacity-100 group-focus-within/tier-info:opacity-100"
          style={{
            color: "var(--hudby-text, #e5e7eb)",
            background: "var(--hudby-surface, #211d29)",
            borderColor: "var(--hudby-border, rgba(148,163,184,.2))",
          }}
        >
          Choose how Auto balances model cost and capability. Low favors cheaper models, while High favors more capable models and may cost more.
        </span>
      </span>
    </div>
  );
}
