import { motion } from "framer-motion";
import { Trash2, Loader2, Pause, KeyRound } from "lucide-react";
import BotAvatar from "@/components/bots/BotAvatar";
import { useT } from "@/lib/i18n";

// Individual API key card with daily usage progress, status, and delete action.
export default function ApiKeyCard({ k, onDelete, deleting }) {
  const t = useT();
  const isPaused = k.status === "paused";
  const hasLimit = (k.daily_credit_limit || 0) > 0;
  const usedCents = k.daily_usage_cents || 0;
  const limitCents = (k.daily_credit_limit || 0) * 100;
  const pct = hasLimit ? Math.min(100, (usedCents / limitCents) * 100) : 0;

  return (
    <motion.div
      initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      className="hudby-surface hudby-border rounded-xl border p-4 transition-colors hover:border-[rgba(var(--hudby-accent-rgb),0.2)]"
    >
      <div className="flex items-start gap-3">
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{
          background: isPaused ? "rgba(var(--hudby-warning-rgb),0.08)" : "rgba(var(--hudby-accent-rgb),0.08)",
        }}>
          {isPaused
            ? <Pause size={16} style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
            : <KeyRound size={16} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <span className="hudby-text-bright truncate text-[14px] font-semibold">{k.name}</span>
            <StatusBadge status={k.status} />
          </div>
          <div className="hudby-muted hudby-mono mt-1 truncate text-[11.5px]">{k.key_prefix}</div>
        </div>
        <button
          onClick={() => onDelete(k)}
          disabled={deleting === k.id}
          className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(var(--hudby-danger-rgb),0.1)] disabled:opacity-50"
          title="Delete key"
        >
          {deleting === k.id ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
        </button>
      </div>

      {/* Metadata row */}
      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5">
        <ModelBadge model={k.model} />
        {k.bot_id && (
          <div className="flex items-center gap-1.5">
            <BotAvatar image_url={null} name={k.bot_name} size={16} />
            <span className="hudby-text truncate text-[12px]">{k.bot_name}</span>
          </div>
        )}
        <span className="hudby-muted text-[11.5px]">{k.request_count || 0} requests</span>
      </div>

      {/* Daily usage progress */}
      {hasLimit && (
        <div className="mt-3">
          <div className="hudby-muted mb-1 flex items-center justify-between text-[11px]">
            <span>Daily limit: {(usedCents / 100).toFixed(2)} / {k.daily_credit_limit} credits</span>
            <span>{pct.toFixed(0)}%</span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full" style={{ background: "rgba(var(--hudby-muted-rgb),0.12)" }}>
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${pct}%`,
                background: isPaused
                  ? "rgb(var(--hudby-warning-rgb))"
                  : pct > 80
                    ? "rgb(var(--hudby-warning-rgb))"
                    : "linear-gradient(90deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-bright-rgb)))",
              }}
            />
          </div>
          {isPaused && (
            <p className="hudby-muted mt-1.5 text-[11px]" style={{ color: "rgb(var(--hudby-warning-rgb))" }}>
              Paused — resets tomorrow at midnight UTC
            </p>
          )}
        </div>
      )}
    </motion.div>
  );
}

function ModelBadge({ model }) {
  const isPro = model === "deepseek-v4-pro";
  return (
    <span
      className="rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{
        color: isPro ? "rgb(var(--hudby-accent-rgb))" : "rgb(var(--hudby-muted-rgb))",
        background: isPro ? "rgba(var(--hudby-accent-rgb),0.1)" : "rgba(var(--hudby-muted-rgb),0.1)",
      }}
    >
      {isPro ? "Pro" : "Flash"}
    </span>
  );
}

function StatusBadge({ status }) {
  const map = {
    active: { label: "Active", color: "rgb(var(--hudby-success-rgb))", bg: "rgba(var(--hudby-success-rgb),0.1)" },
    paused: { label: "Paused", color: "rgb(var(--hudby-warning-rgb))", bg: "rgba(var(--hudby-warning-rgb),0.1)" },
    revoked: { label: "Revoked", color: "rgb(var(--hudby-muted-rgb))", bg: "rgba(var(--hudby-muted-rgb),0.1)" },
    expired: { label: "Expired", color: "rgb(var(--hudby-warning-rgb))", bg: "rgba(var(--hudby-warning-rgb),0.1)" },
  };
  const s = map[status] || map.active;
  return (
    <span className="shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium" style={{ color: s.color, background: s.bg }}>{s.label}</span>
  );
}