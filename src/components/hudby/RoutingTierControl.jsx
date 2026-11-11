import { Info } from "lucide-react";

const TIERS = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Med" },
  { value: "high", label: "High" },
];

export default function RoutingTierControl({ modelId, value = "low", onChange, disabled = false }) {
  if (modelId !== "openrouter/auto" && modelId !== "openrouter/auto-code") return null;

  const active = TIERS.find((tier) => tier.value === value) || TIERS[0];

  return (
    <div
      className="flex shrink-0 items-center"
      style={{ gap: 7, minHeight: 28 }}
    >
      <span
        className="select-none"
        style={{
          color: "var(--hudby-muted, #9292a0)",
          fontSize: 10,
          fontWeight: 600,
          letterSpacing: "0.035em",
          lineHeight: 1,
        }}
      >
        Cost
      </span>

      <div
        role="group"
        aria-label="Model cost preference"
        className="flex items-center"
        style={{
          gap: 2,
          padding: 3,
          borderRadius: 9,
          background: "rgba(148, 163, 184, 0.075)",
          border: "1px solid var(--hudby-border, rgba(148,163,184,.13))",
        }}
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
              className="rounded-md transition-all duration-150 disabled:cursor-not-allowed disabled:opacity-50"
              style={{
                minWidth: 34,
                height: 22,
                padding: "0 7px",
                border: "1px solid transparent",
                borderRadius: 6,
                background: selected ? "var(--hudby-surface, rgba(255,255,255,.1))" : "transparent",
                color: selected ? "var(--hudby-text, #f4f4f5)" : "var(--hudby-muted, #9292a0)",
                boxShadow: selected ? "0 1px 2px rgba(0,0,0,.16), inset 0 0 0 1px var(--hudby-border, rgba(148,163,184,.12))" : "none",
                fontSize: 10,
                fontWeight: selected ? 650 : 550,
                lineHeight: 1,
                cursor: disabled ? "not-allowed" : "pointer",
                transition: "background 140ms ease, color 140ms ease, box-shadow 140ms ease",
              }}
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
          className="flex items-center justify-center rounded-full transition-colors hover:bg-black/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[rgb(var(--hudby-accent-rgb))] dark:hover:bg-white/10"
          style={{
            width: 18,
            height: 18,
            padding: 0,
            color: "var(--hudby-muted, #9292a0)",
            background: "transparent",
          }}
        >
          <Info size={12} strokeWidth={1.8} />
        </button>
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full right-0 z-50 opacity-0 shadow-xl transition-opacity duration-150 group-hover/tier-info:opacity-100 group-focus-within/tier-info:opacity-100"
          style={{
            width: 232,
            maxWidth: "min(232px, calc(100vw - 32px))",
            marginBottom: 8,
            padding: "9px 11px",
            borderRadius: 9,
            border: "1px solid var(--hudby-border, rgba(148,163,184,.18))",
            color: "var(--hudby-text, #e5e7eb)",
            background: "var(--hudby-surface, #211d29)",
            fontSize: 11,
            fontWeight: 450,
            lineHeight: 1.5,
            textAlign: "left",
            letterSpacing: 0,
            whiteSpace: "normal",
          }}
        >
          Choose how Auto balances cost and capability. Low favors cheaper models; High favors more capable models and may cost more.
        </span>
      </span>
    </div>
  );
}
