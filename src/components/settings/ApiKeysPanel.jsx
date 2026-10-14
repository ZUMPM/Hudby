import { useState, useEffect } from "react";
import { Link } from "react-router-dom";
import { KeyRound, Trash2, Loader2, ArrowUpRight, Pause } from "lucide-react";
import { base44 } from "@/api/base44Client";

// Compact API keys list for the Settings page — shows keys with inline delete.
export default function ApiKeysPanel() {
  const [keys, setKeys] = useState([]);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const page = await base44.entities.ApiKey.filter(
        {},
        { sort: "-created_date", limit: 8, fields: ["name", "key_prefix", "status", "model", "daily_credit_limit", "daily_usage_cents", "daily_usage_date", "total_credit_limit", "total_usage_cents"] }
      );
      setKeys(page.items || []);
    } catch { setKeys([]); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, []);

  const deleteKey = async (id) => {
    setDeleting(id);
    try {
      await base44.entities.ApiKey.delete(id);
      setKeys((prev) => prev.filter((k) => k.id !== id));
    } finally { setDeleting(null); }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-8">
        <Loader2 size={16} className="animate-spin hudby-muted" />
      </div>
    );
  }

  if (!keys.length) {
    return (
      <div className="flex flex-col items-center justify-center py-8 text-center">
        <div className="hudby-muted mb-2 flex h-10 w-10 items-center justify-center rounded-full hudby-surface-3">
          <KeyRound size={18} />
        </div>
        <p className="hudby-text text-[13px] font-medium">No API keys yet</p>
        <p className="hudby-muted mt-0.5 text-[12px]">Create a key to use the Hudby API.</p>
      </div>
    );
  }

  return (
    <div className="hudby-scroll max-h-[280px] min-h-0 flex-1 overflow-y-auto pr-1">
      <div className="space-y-2">
        {keys.map((k) => {
          const isPaused = k.status === "paused";
          return (
            <div
              key={k.id}
              className="flex items-center gap-3 rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))] p-3 transition-colors hover:border-[rgb(var(--hudby-border-rgb))]"
            >
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg hudby-surface-3">
                {isPaused ? <Pause size={14} className="hudby-muted" /> : <KeyRound size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
              </div>
              <div className="min-w-0 flex-1">
                <div className="hudby-text-bright truncate text-[13px] font-semibold">{k.name}</div>
                <div className="hudby-muted hudby-mono truncate text-[11px]">{k.key_prefix}</div>
              </div>
              <span
                className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                style={isPaused
                  ? { background: "rgba(var(--hudby-warning-rgb),0.1)", color: "rgb(var(--hudby-warning-rgb))" }
                  : { background: "rgba(var(--hudby-success-rgb),0.1)", color: "rgb(var(--hudby-success-rgb))" }}
              >
                {isPaused ? "Paused" : "Active"}
              </span>
              <button
                onClick={() => deleteKey(k.id)}
                disabled={deleting === k.id}
                className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors hover:bg-[rgba(var(--hudby-danger-rgb),0.1)] disabled:opacity-50"
                title="Delete key"
              >
                {deleting === k.id ? <Loader2 size={13} className="animate-spin" /> : <Trash2 size={13} />}
              </button>
            </div>
          );
        })}
      </div>
      <Link to="/api-keys" className="hudby-muted hover:hudby-text mt-3 flex items-center justify-center gap-1 text-[12px] font-medium transition-colors">
        Manage all API keys <ArrowUpRight size={12} />
      </Link>
    </div>
  );
}