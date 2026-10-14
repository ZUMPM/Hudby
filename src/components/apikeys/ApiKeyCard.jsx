import { motion } from "framer-motion";
import { Trash2, Loader2, Pause, Ban, KeyRound, Gauge, CalendarClock } from "lucide-react";
import BotAvatar from "@/components/bots/BotAvatar";

// Compact API key card for the scrollable list — shows usage limits and delete only.
export default function ApiKeyCard({ k, onDelete, deleting }) {
  const isPaused = k.status === "paused";
  const isRevoked = k.status === "revoked";
  const hasDaily = (k.daily_credit_limit || 0) > 0;
  const hasTotal = (k.total_credit_limit || 0) > 0;

  return (
    <motion.div
      layout
      initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.98 }}
      className="rounded-xl border p-3.5 transition-colors"
      style={{
        borderColor: isRevoked ? "rgba(var(--hudby-danger-rgb),0.2)" : isPaused ? "rgba(var(--hudby-warning-rgb),0.2)" : "rgba(var(--hudby-border-rgb),0.6)",
        background: isRevoked ? "rgba(var(--hudby-danger-rgb),0.03)" : "rgb(var(--hudby-surface-rgb))",
      }}
    >
      {/* Top row: icon + name + status + delete */}
      <div className="flex items-center gap-2.5">
        <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{
          background: isRevoked ? "rgba(var(--hudby-danger-rgb),0.08)" : isPaused ? "rgba(var(--hudby-warning-rgb),0.08)" : "rgba(var(--hudby-accent-rgb),0.08)",
        }}>
          {isRevoked
            ? <Ban size={14} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
            : isPaused
              ? <Pause size={14} style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
              : <KeyRound size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="hudby-text-bright truncate text-[13.5px] font-semibold">{k.name}</span>
            <StatusBadge status={k.status} />
          </div>
          <div className="hudby-muted hudby-mono mt-0.5 truncate text-[11px]">{k.key_prefix}</div>
        </div>
        <button
          onClick={() => onDelete(k)}
          disabled={deleting === k.id}
          className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-danger-rgb),0.1)] disabled:opacity-50"
          title="Delete key"
        >
          {deleting === k.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
        </button>
      </div>

      {/* Metadata row */}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 pl-[42px]">
        <ModelBadge model={k.model} />
        {k.bot_id && (
          <div className="flex items-center gap-1">
            <BotAvatar image_url={null} name={k.bot_name} size={14} />
            <span className="hudby-text truncate text-[11.5px]">{k.bot_name}</span>
          </div>
        )}
        <span className="hudby-muted text-[11px]">{k.request_count || 0} reqs</span>
      </div>

      {/* Usage limits */}
      {(hasDaily || hasTotal) && (
        <div className="mt-2.5 space-y-2 pl-[42px]">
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
    <div>
      <div className="hudby-muted mb-1 flex items-center justify-between text-[10.5px]">
        <span className="flex items-center gap-1"><Icon size={10} /> {label}</span>
        <span>{(used / 100).toFixed(2)} / {(limit / 100).toFixed(0)} cr</span>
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
    <span className="rounded-full px-1.5 py-0.5 text-[10.5px] font-medium" style={{
      color: isPro ? "rgb(var(--hudby-accent-rgb))" : "rgb(var(--hudby-muted-rgb))",
      background: isPro ? "rgba(var(--hudby-accent-rgb),0.1)" : "rgba(var(--hudby-muted-rgb),0.1)",
    }}>{isPro ? "Pro" : "Flash"}</span>
  );
}

function StatusBadge({ status }) {
  const map = {
    active: { label: "Active", color: "rgb(var(--hudby-success-rgb))", bg: "rgba(var(--hudby-success-rgb),0.1)" },
    paused: { label: "Paused", color: "rgb(var(--hudby-warning-rgb))", bg: "rgba(var(--hudby-warning-rgb),0.1)" },
    revoked: { label: "Revoked", color: "rgb(var(--hudby-danger-rgb))", bg: "rgba(var(--hudby-danger-rgb),0.1)" },
    expired: { label: "Expired", color: "rgb(var(--hudby-warning-rgb))", bg: "rgba(var(--hudby-warning-rgb),0.1)" },
  };
  const s = map[status] || map.active;
  return <span className="shrink-0 rounded-full px-1.5 py-0.5 text-[10.5px] font-medium" style={{ color: s.color, background: s.bg }}>{s.label}</span>;
}