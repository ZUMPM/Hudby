import { Info, AlertTriangle, Lightbulb, CheckCircle2 } from "lucide-react";

const STYLES = {
  info: { icon: Info, color: "var(--hudby-accent-rgb)", bg: "rgba(var(--hudby-accent-rgb),0.06)", border: "rgba(var(--hudby-accent-rgb),0.2)" },
  warning: { icon: AlertTriangle, color: "var(--hudby-warning-rgb)", bg: "rgba(var(--hudby-warning-rgb),0.06)", border: "rgba(var(--hudby-warning-rgb),0.2)" },
  tip: { icon: Lightbulb, color: "var(--hudby-success-rgb)", bg: "rgba(var(--hudby-success-rgb),0.06)", border: "rgba(var(--hudby-success-rgb),0.2)" },
  success: { icon: CheckCircle2, color: "var(--hudby-success-rgb)", bg: "rgba(var(--hudby-success-rgb),0.06)", border: "rgba(var(--hudby-success-rgb),0.2)" },
};

export default function Callout({ type = "info", title, children }) {
  const s = STYLES[type] || STYLES.info;
  const Icon = s.icon;
  return (
    <div className="hudby-docs-callout my-4 flex gap-3 rounded-lg border p-3.5" style={{ borderColor: s.border, background: s.bg }}>
      <Icon size={16} style={{ color: `rgb(${s.color})` }} className="mt-0.5 shrink-0" />
      <div className="min-w-0 flex-1">
        {title && <div className="hudby-text-bright mb-1 text-[13px] font-semibold">{title}</div>}
        <div className="hudby-text text-[13.5px] leading-relaxed">{children}</div>
      </div>
    </div>
  );
}