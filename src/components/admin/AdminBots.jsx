import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Check, X, Loader2, Bot as BotIcon, Clock, FlaskConical, RefreshCw } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function AdminBots() {
  const navigate = useNavigate();
  const [bots, setBots] = useState([]);
  const [loading, setLoading] = useState(true);
  const [acting, setActing] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => { loadBots(); }, []);

  const loadBots = async () => {
    setLoading(true);
    try {
      const res = await base44.functions.invoke("adminAction", { action: "list_pending_bots" });
      setBots(res.data?.bots || []);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to load bots");
    } finally { setLoading(false); }
  };

  const approve = async (botId) => {
    setActing(botId);
    try {
      await base44.functions.invoke("adminAction", { action: "approve_bot", bot_id: botId });
      setBots((prev) => prev.filter((b) => b.id !== botId));
    } catch (e) {
      setError(e?.response?.data?.error || e?.message);
      await loadBots();
    } finally { setActing(null); }
  };

  const reject = async (botId) => {
    setActing(botId);
    try {
      await base44.functions.invoke("adminAction", { action: "reject_bot", bot_id: botId });
      setBots((prev) => prev.filter((b) => b.id !== botId));
    } catch (e) {
      setError(e?.response?.data?.error || e?.message);
      await loadBots();
    } finally { setActing(null); }
  };

  const testBot = (bot) => {
    navigate(`/chat?bot=${bot.id}`);
  };

  return (
    <div>
      <div className="mb-6 flex items-end justify-between gap-3">
        <div>
          <h1 className="hudby-text-bright text-[22px] font-semibold tracking-tight">Bot Approval</h1>
          <p className="hudby-muted mt-1 text-[13px]">Review bots before they appear in Discover. Test a bot first, then approve or reject.</p>
        </div>
        <button
          onClick={loadBots}
          disabled={loading}
          className="hudby-surface hudby-border flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[12px] font-medium disabled:opacity-50"
        >
          {loading ? <Loader2 size={13} className="animate-spin" /> : <RefreshCw size={13} />} Refresh
        </button>
      </div>

      {error && (
        <div className="mb-4 flex items-center justify-between gap-2 rounded-lg p-3 text-[12.5px]" style={{ background: "rgba(var(--hudby-danger-rgb),0.08)", color: "rgb(var(--hudby-danger-rgb))" }}>
          <span>{error}</span>
          <button onClick={() => setError(null)}><X size={14} /></button>
        </div>
      )}

      {loading ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />)}</div>
      ) : bots.length === 0 ? (
        <div className="hudby-surface hudby-border flex flex-col items-center justify-center rounded-xl border py-16 text-center">
          <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.08)" }}>
            <Check size={26} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
          </div>
          <h3 className="hudby-text-bright text-[15px] font-semibold">All caught up</h3>
          <p className="hudby-muted mt-1 text-[13px]">No bots are waiting for approval.</p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {bots.map((bot) => (
            <motion.div key={bot.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              className="hudby-surface hudby-border rounded-xl border p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-white"
                    style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
                    {(bot.name?.[0] || "B").toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="hudby-text-bright text-[14px] font-semibold truncate">{bot.name}</div>
                    <div className="hudby-muted truncate text-[12px]">{bot.description || "No description"}</div>
                    <div className="hudby-muted mt-0.5 flex items-center gap-2 text-[11px]">
                      <span className="flex items-center gap-1"><Clock size={11} /> {new Date(bot.created_date).toLocaleDateString()}</span>
                      <span className="rounded-md border px-1.5 py-0.5 font-mono" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)" }}>
                        {bot.id.slice(0, 10)}…
                      </span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                  <button
                    onClick={() => testBot(bot)}
                    disabled={acting === bot.id}
                    className="hudby-surface hudby-border flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-medium transition-colors disabled:opacity-50"
                    style={{ color: "rgb(var(--hudby-accent-rgb))" }}
                  >
                    <FlaskConical size={13} /> Test
                  </button>
                  <button
                    onClick={() => approve(bot.id)} disabled={acting === bot.id}
                    className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12px] font-medium text-white transition-colors disabled:opacity-50"
                    style={{ background: "rgb(var(--hudby-success-rgb))" }}
                  >
                    {acting === bot.id ? <Loader2 size={13} className="animate-spin" /> : <Check size={13} />} Approve
                  </button>
                  <button
                    onClick={() => reject(bot.id)} disabled={acting === bot.id}
                    className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors disabled:opacity-50"
                    style={{ borderColor: "rgba(var(--hudby-danger-rgb),0.3)", color: "rgb(var(--hudby-danger-rgb))" }}
                  >
                    <X size={13} /> Reject
                  </button>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      )}
    </div>
  );
}