import { motion } from "framer-motion";
import { Trash2, Loader2, Pause, Ban, KeyRound, Gauge, CalendarClock } from "lucide-react";

// Compact API key row for the scrollable list — tight, polished, single-row layout.
export default function ApiKeyCard({ k, onDelete, deleting }) {
  const isPaused = k.status === "paused";
  const isRevoked = k.status === "revoked";
  const hasDaily = (k.daily_credit_limit || 0) > 0;
  const hasTotal = (k.total_credit_limit || 0) > 0;
  const dimmed = isPaused || isRevoked;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.15 }}
      className="rounded-lg border transition-colors"
      style={{
        borderColor: isRevoked
          ? "rgba(var(--hudby-danger-rgb),0.18)"
          : isPaused
            ? "rgba(var(--hudby-warning-rgb),0.18)"
            : "rgba(var(--hudby-border-rgb),0.5)",
        background: isRevoked
          ? "rgba(var(--hudby-danger-rgb),0.025)"
          : "rgb(var(--hudby-surface-rgb))",
      }}
    >
      <div className="flex items-center gap-2 px-2.5 py-2">
        {/* Status dot */}
        <div
          className="h-1.5 w-1.5 shrink-0 rounded-full"
          style={{
            background: isRevoked
              ? "rgb(var(--hudby-danger-rgb))"
              : isPaused
                ? "rgb(var(--hudby-warning-rgb))"
                : "rgb(var(--hudby-success-rgb))",
            opacity: dimmed ? 0.7 : 1,
          }}
        />

        {/* Name + prefix */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5">
            <span className={`truncate text-[12.5px] font-semibold ${dimmed ? "hudby-muted" : "hudby-text-bright"}`}>{k.name}</span>
            <StatusBadge status={k.status} />
          </div>
          <div className="hudby-muted hudby-mono mt-px truncate text-[10.5px]">{k.key_prefix}</div>
        </div>

        {/* Meta badges */}
        <div className="flex shrink-0 items-center gap-1.5">
          <ModelBadge model={k.model} />
          {k.bot_name && (
            <span className="hidden truncate rounded px-1.5 py-px text-[10px] font-medium sm:inline-block" style={{ background: "rgba(var(--hudby-muted-rgb),0.1)", color: "rgb(var(--hudby-muted-rgb))" }}>
              {k.bot_name}
            </span>
          )}
          <span className="hudby-muted text-[10.5px] tabular-nums">{k.request_count || 0} req</span>
        </div>

        {/* Delete */}
        <button
          onClick={() => onDelete(k)}
          disabled={deleting === k.id}
          className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-6 w-6 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-danger-rgb),0.1)] disabled:opacity-50"
          title="Delete key"
        >
          {deleting === k.id ? <Loader2 size={12} className="animate-spin" /> : <Trash2 size={12} />}
        </button>
      </div>

      {/* Usage bars — only when limits are set */}
      {(hasDaily || hasTotal) && (
        <div className="flex gap-3 px-2.5 pb-2 pt-px">
          {hasDaily && <UsageBar icon={CalendarClock} label="Daily" used={k.daily_usage_cents || 0} limit={k.daily_credit_limit * 100} paused={isPaused} />}
          {hasTotal && <UsageBar icon={Gauge} label="Total" used={k.total_usage_cents || 0} limit={k.total_credit_limit * 100} revoked={isRevoked} />}
        </div>
      )}
    </motion.div>
  );
}

function UsageBar({ icon: Icon, label, used, limit, paused, revoked }) {
  const pct = Math.min(100, (used / limit) * 100);
  const color = revoked
    ? "rgb(var(--hudby-danger-rgb))"
    : paused || pct > 80
      ? "rgb(var(--hudby-warning-rgb))"
      : "rgb(var(--hudby-accent-rgb))";
  return (
    <div className="flex-1">
      <div className="hudby-muted mb-0.5 flex items-center justify-between text-[9.5px]">
        <span className="flex items-center gap-0.5"><Icon size={9} /> {label}</span>
        <span className="tabular-nums">{(used / 100).toFixed(2)}/{(limit / 100).toFixed(0)}</span>
      </div>
      <div className="h-0.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(var(--hudby-muted-rgb),0.12)" }}>
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
      </div>
    </div>
  );
}

function ModelBadge({ model }) {
  const isPro = model === "deepseek-v4-pro";
  return (
    <span
      className="shrink-0 rounded px-1.5 py-px text-[10px] font-medium"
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
    paused: { label: "Paused", color: "rgb(var(--hudby-warning-rgb))", bg: "rgba(var(--hudby-warning-rgb),0.1)" },
    revoked: { label: "Revoked", color: "rgb(var(--hudby-danger-rgb))", bg: "rgba(var(--hudby-danger-rgb),0.1)" },
    expired: { label: "Expired", color: "rgb(var(--hudby-warning-rgb))", bg: "rgba(var(--hudby-warning-rgb),0.1)" },
  };
  const s = map[status];
  if (!s) return null;
  return <span className="shrink-0 rounded px-1.5 py-px text-[10px] font-medium" style={{ color: s.color, background: s.bg }}>{s.label}</span>;
}