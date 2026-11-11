import { Info, SlidersHorizontal } from "lucide-react";

const TIERS = [
  {
    value: "low",
    label: "Low",
    color: "#34D399",
    tint: "rgba(52, 211, 153, .13)",
    border: "rgba(52, 211, 153, .34)",
  },
  {
    value: "medium",
    label: "Med",
    color: "#FBBF24",
    tint: "rgba(251, 191, 36, .13)",
    border: "rgba(251, 191, 36, .34)",
  },
  {
    value: "high",
    label: "High",
    color: "#A78BFA",
    tint: "rgba(167, 139, 250, .14)",
    border: "rgba(167, 139, 250, .36)",
  },
];

export default function RoutingTierControl({ modelId, value = "low", onChange, disabled = false }) {
  if (modelId !== "openrouter/auto" && modelId !== "openrouter/auto-code") return null;

  const active = TIERS.find((tier) => tier.value === value) || TIERS[0];

  return (
    <div className="flex shrink-0 items-center" style={{ gap: 7, minHeight: 28 }}>
      <span
        className="inline-flex select-none items-center"
        style={{
          gap: 4,
          height: 22,
          padding: "0 7px",
          borderRadius: 6,
          border: "1px solid var(--hudby-border, rgba(148,163,184,.16))",
          background: "rgba(148, 163, 184, .055)",
          color: "var(--hudby-muted, #a1a1aa)",
          fontSize: 9,
          fontWeight: 650,
          letterSpacing: ".055em",
          lineHeight: 1,
          textTransform: "uppercase",
        }}
      >
        <SlidersHorizontal size={10} strokeWidth={2} />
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
          background: "rgba(148, 163, 184, 0.065)",
          border: "1px solid var(--hudby-border, rgba(148,163,184,.14))",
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
              title={tier.label === "Low" ? "Favor lower-cost models" : tier.label === "Med" ? "Balance cost and capability" : "Favor more capable models"}
              className="rounded-md transition-all duration-150 hover:!border-[var(--tier-border)] hover:!bg-[var(--tier-tint)] hover:!text-[var(--tier-color)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--tier-color)] disabled:cursor-not-allowed disabled:opacity-45"
              style={{
                "--tier-color": tier.color,
                "--tier-tint": tier.tint,
                "--tier-border": tier.border,
                minWidth: 35,
                height: 23,
                padding: "0 8px",
                border: selected ? `1px solid ${tier.border}` : "1px solid transparent",
                borderRadius: 6,
                background: selected ? tier.tint : "transparent",
                color: selected ? tier.color : "var(--hudby-muted, #9292a0)",
                boxShadow: selected ? "0 1px 2px rgba(0,0,0,.12)" : "none",
                fontSize: 10,
                fontWeight: selected ? 700 : 550,
                lineHeight: 1,
                cursor: disabled ? "not-allowed" : "pointer",
                transition: "background 140ms ease, color 140ms ease, border-color 140ms ease, box-shadow 140ms ease",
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
