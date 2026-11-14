import { motion } from "framer-motion";
import { Trash2, Loader2 } from "lucide-react";
import ApiKeyStatus from "@/components/apikeys/ApiKeyStatus";
import ApiKeyUsage from "@/components/apikeys/ApiKeyUsage";

export default function ApiKeyCard({ k, onDelete, deleting }) {
  const hasDaily = (k.daily_credit_limit || 0) > 0;
  const hasTotal = (k.total_credit_limit || 0) > 0;
  const modelLabel = ["hudby-pro", "deepseek-v4-pro"].includes(k.model) ? "Pro" : ["hudby-flash", "deepseek-flash"].includes(k.model) ? "Flash" : String(k.model || "Model").split("/").pop().replace(/[-_]/g, " ");
  return (
    <motion.div layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}
      className="api-surface-hover min-w-0 rounded-xl bg-[rgb(var(--hudby-surface-rgb))] px-3 py-2">
      <div className="flex items-center gap-2.5">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <h3 className="hudby-text-bright truncate text-[13px] font-semibold" title={k.name}>{k.name}</h3>
            <ApiKeyStatus status={k.status} />
          </div>
          <div className="hudby-muted mt-0.5 flex min-w-0 items-center gap-2 text-[11px]">
            <code className="hudby-mono min-w-0 truncate">{k.key_prefix}</code>
            <span className="hudby-surface-3 shrink-0 rounded px-1.5 py-px text-[10.5px]">{modelLabel}</span>
            {k.bot_name && <span className="min-w-0 max-w-[80px] truncate" title={k.bot_name}>{k.bot_name}</span>}
            <span className="ml-auto shrink-0 tabular-nums">{k.request_count || 0} requests</span>
          </div>
        </div>
        <button type="button" onClick={() => onDelete(k)} disabled={deleting === k.id} aria-label={`Delete ${k.name}`} title="Delete key"
          className="hudby-muted flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[rgb(var(--hudby-danger-rgb)/0.1)] hover:text-[rgb(var(--hudby-danger-rgb))] disabled:opacity-50">
          {deleting === k.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
        </button>
      </div>
      {(hasDaily || hasTotal) && (
        <div className="mt-2 flex gap-3">
          {hasDaily && <ApiKeyUsage label="Daily" used={k.daily_usage_cents || 0} limit={k.daily_credit_limit * 100} paused={k.status === "paused"} />}
          {hasTotal && <ApiKeyUsage label="Total" used={k.total_usage_cents || 0} limit={k.total_credit_limit * 100} revoked={k.status === "revoked"} />}
        </div>
      )}
    </motion.div>
  );
}