import { motion } from "framer-motion";
import { Trash2, Loader2, Pause, Ban, Gauge, CalendarClock } from "lucide-react";

// API key card — matches the connector card aesthetic:
// surface-3 border, surface bg, hover lifts to border + surface-2.
export default function ApiKeyCard({ k, onDelete, deleting }) {
  const isPaused = k.status === "paused";
  const isRevoked = k.status === "revoked";
  const hasDaily = (k.daily_credit_limit || 0) > 0;
  const hasTotal = (k.total_credit_limit || 0) > 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
      transition={{ duration: 0.2 }}
      className="relative flex flex-col rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))] p-3.5 transition-colors duration-300 hover:border-[rgb(var(--hudby-border-rgb))] hover:bg-[rgb(var(--hudby-surface-2-rgb))]"
      style={isRevoked ? { background: "rgba(var(--hudby-danger-rgb),0.025)" } : isPaused ? { background: "rgba(var(--hudby-warning-rgb),0.02)" } : undefined}
    >
      {/* Top row: status dot + name + badges + delete */}
      <div className="flex items-center gap-2.5">
        <div
          className="h-2 w-2 shrink-0 rounded-full"
          style={{
            background: isRevoked ? "rgb(var(--hudby-danger-rgb))" : isPaused ? "rgb(var(--hudby-warning-rgb))" : "rgb(var(--hudby-success-rgb))",
          }}
        />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h3 className="hudby-text-bright truncate text-[13.5px] font-semibold">{k.name}</h3>
            <StatusBadge status={k.status} />
          </div>
          <div className="hudby-muted hudby-mono mt-0.5 truncate text-[10.5px]">{k.key_prefix}</div>
        </div>
        <button
          onClick={() => onDelete(k)}
          disabled={deleting === k.id}
          className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(var(--hudby-danger-rgb),0.1)] disabled:opacity-50"
          title="Delete key"
        >
          {deleting === k.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
        </button>
      </div>

      {/* Meta row */}
      <div className="mt-2 flex flex-wrap items-center gap-1.5 pl-[18px]">
        <ModelBadge model={k.model} />
        {k.bot_name && (
          <span className="hudby-muted rounded-md hudby-surface-3 px-1.5 py-0.5 text-[10.5px]">{k.bot_name}</span>
        )}
        <span className="hudby-muted text-[10.5px] tabular-nums">{k.request_count || 0} requests</span>
      </div>

      {/* Usage bars */}
      {(hasDaily || hasTotal) && (
        <div className="mt-2.5 flex gap-4 pl-[18px]">
          {hasDaily && <UsageBar icon={CalendarClock} label="Daily" used={k.daily_usage_cents || 0} limit={k.daily_credit_limit * 100} paused={isPaused} />}
          {hasTotal && <UsageBar icon={Gauge} label="Total" used={k.total_usage_cents || 0} limit={k.total_credit_limit * 100} revoked={isRevoked} />}
        </div>
      )}
    </motion.div>
  );
}

function UsageBar({ icon: Icon, label, used, limit, paused, revoked }) {
  const pct = Math.min(100, (used / limit) * 100);
  const color = revoked ? "rgb(var(--hudby-danger-rgb))" : paused || pct > 80 ? "rgb(var(--hudby-warning-rgb))" : "rgb(var(--hudby-accent-rgb))";
  return (
    <div className="flex-1">
      <div className="hudby-muted mb-1 flex items-center justify-between text-[10px]">
        <span className="flex items-center gap-1"><Icon size={10} /> {label}</span>
        <span className="tabular-nums">{(used / 100).toFixed(2)} / {(limit / 100).toFixed(0)} cr</span>
      </div>
      <div className="h-1 w-full overflow-hidden rounded-full" style={{ background: "rgba(var(--hudby-muted-rgb),0.12)" }}>
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

function ModelBadge({ model }) {
  const isPro = model === "deepseek-v4-pro";
  return (
    <span
      className="rounded-md px-1.5 py-0.5 text-[10.5px] font-medium"
      style={{
        color: isPro ? "rgb(var(--hudby-accent-rgb))" : "rgb(var(--hudby-muted-rgb))",
        background: isPro ? "rgba(var(--hudby-accent-rgb),0.1)" : "rgba(var(--hudby-muted-rgb),0.08)",
      }}
    >
      {isPro ? "Pro" : "Flash"}
    </span>
  );
}

function StatusBadge({ status }) {
  const map = {
    active: null,
    paused: { label: "Paused", tone: "--hudby-warning-rgb" },
    revoked: { label: "Revoked", tone: "--hudby-danger-rgb" },
    expired: { label: "Expired", tone: "--hudby-warning-rgb" },
  };
  const s = map[status];
  if (!s) return null;
  return (
    <span
      className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
      style={{ background: `rgba(var(${s.tone}),0.1)`, color: `rgb(var(${s.tone}))` }}
    >
      {s.label}
    </span>
  );
}