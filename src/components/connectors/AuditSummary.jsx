import { Loader2, RefreshCw } from "lucide-react";
import { READINESS, READINESS_ORDER, readinessOf } from "@/lib/connectorStatus";

export default function AuditSummary({ providers, audits, group, onGroup, isAdmin, onRecheck, rechecking }) {
  const counts = {};
  let verified = 0;
  let lastChecked = null;
  providers.forEach((p) => {
    const a = audits[p.id];
    const k = readinessOf(a);
    counts[k] = (counts[k] || 0) + 1;
    if (a?.verified_at) verified++;
    if (a?.checked_at && (!lastChecked || a.checked_at > lastChecked)) lastChecked = a.checked_at;
  });

  const chips = [
    { key: "all", label: "All", count: providers.length },
    ...READINESS_ORDER.filter((k) => counts[k]).map((k) => ({ key: k, label: READINESS[k].label, count: counts[k], hint: READINESS[k].hint })),
    ...(verified ? [{ key: "verified", label: "Verified", count: verified, hint: "A real sign-in has succeeded" }] : []),
  ];

  return (
    <div className="mb-4 flex flex-wrap items-center gap-1.5">
      {chips.map((c) => (
        <button
          key={c.key}
          title={c.hint}
          onClick={() => onGroup(c.key)}
          className={`rounded-full border px-3 py-1 text-[12px] font-medium transition-colors ${group === c.key ? "hudby-text-bright" : "hudby-muted hudby-border hover:hudby-text"}`}
          style={group === c.key ? { borderColor: "rgb(var(--hudby-accent-rgb) / 0.35)", background: "rgb(var(--hudby-accent-rgb) / 0.1)" } : undefined}
        >
          {c.label} <span className="hudby-muted ml-0.5">{c.count}</span>
        </button>
      ))}
      <div className="ml-auto flex items-center gap-3">
        {lastChecked && <span className="hudby-muted text-[11px]">Checked {new Date(lastChecked).toLocaleString()}</span>}
        {isAdmin && (
          <button
            onClick={onRecheck}
            disabled={rechecking}
            className="hudby-border hudby-text flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgb(var(--hudby-accent-rgb)/0.06)] disabled:opacity-60"
          >
            {rechecking ? <Loader2 size={12} className="animate-spin" /> : <RefreshCw size={12} />}
            {rechecking ? "Checking providers…" : "Re-check all"}
          </button>
        )}
      </div>
    </div>
  );
}