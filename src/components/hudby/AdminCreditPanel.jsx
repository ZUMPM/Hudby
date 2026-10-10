import { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, Plus, Minus, X, Wallet, Check, AlertCircle } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function AdminCreditPanel() {
  const [users, setUsers] = useState([]);
  const [wallets, setWallets] = useState({});
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [mode, setMode] = useState("add"); // "add" | "remove"
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const [usersRes, walletsPage] = await Promise.all([
          base44.entities.User.list({ limit: 100 }),
          base44.entities.Wallet.filter({}, { limit: 100 }),
        ]);
        const userList = Array.isArray(usersRes) ? usersRes : (usersRes.items || []);
        setUsers(userList);
        const map = {};
        (walletsPage.items || []).forEach((w) => { map[w.created_by_id] = w; });
        setWallets(map);
      } catch { setUsers([]); }
      finally { setLoading(false); }
    })();
  }, []);

  const filtered = users.filter((u) => {
    const q = search.toLowerCase();
    return !q || (u.email || "").toLowerCase().includes(q) || (u.full_name || "").toLowerCase().includes(q);
  });

  const fmt = (cents) => `$${((cents || 0) / 100).toFixed(2)}`;

  const submit = async () => {
    const dollars = parseFloat(amount);
    if (!selected || isNaN(dollars) || dollars <= 0) return;
    const cents = Math.round(dollars * 100) * (mode === "remove" ? -1 : 1);
    setBusy(true); setFeedback(null);
    try {
      const res = await base44.functions.invoke("adjustCredits", {
        user_id: selected.id,
        amount_cents: cents,
        description: description || undefined,
      });
      const data = res.data || res;
      if (data.success) {
        setWallets((prev) => ({
          ...prev,
          [selected.id]: { ...prev[selected.id], balance: data.new_balance },
        }));
        setFeedback({ type: "success", message: `Balance updated to ${fmt(data.new_balance)}` });
        setAmount(""); setDescription("");
      } else {
        setFeedback({ type: "error", message: data.error || "Adjustment failed" });
      }
    } catch (e) {
      setFeedback({ type: "error", message: e?.response?.data?.error || e.message || "Request failed" });
    } finally { setBusy(false); }
  };

  return (
    <div className="mt-6">
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-7 w-7 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
          <Wallet size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <div>
          <h2 className="hudby-text-bright text-[15px] font-semibold">Credit Management</h2>
          <p className="hudby-muted text-[12px]">Adjust any user's credit balance</p>
        </div>
      </div>

      <div className="hudby-surface hudby-border rounded-xl border p-4">
        {/* Search */}
        <div className="relative mb-3">
          <Search size={14} className="hudby-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search users by email or name..."
            className="hudby-border hudby-surface-2 hudby-text w-full rounded-lg border py-2 pl-9 pr-3 text-[13px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
          />
        </div>

        {/* User list */}
        <div className="hudby-scroll max-h-[280px] space-y-1 overflow-y-auto">
          {loading ? (
            <div className="py-8 text-center hudby-muted text-[12px]">Loading users...</div>
          ) : filtered.length === 0 ? (
            <div className="py-8 text-center hudby-muted text-[12px]">No users found</div>
          ) : (
            filtered.map((u) => {
              const w = wallets[u.id];
              const isActive = selected?.id === u.id;
              return (
                <button
                  key={u.id}
                  onClick={() => { setSelected(u); setFeedback(null); }}
                  className="hudby-border flex w-full items-center justify-between rounded-lg border p-2.5 text-left transition-colors"
                  style={isActive ? {
                    borderColor: "rgb(var(--hudby-accent-rgb))",
                    background: "rgba(var(--hudby-accent-rgb),0.06)",
                  } : { borderColor: "transparent" }}
                >
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white"
                      style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
                      {(u.full_name?.[0] || u.email?.[0] || "U").toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="hudby-text-bright truncate text-[13px] font-medium">
                        {u.full_name || u.email?.split("@")[0]}
                      </div>
                      <div className="hudby-muted truncate text-[11px]">{u.email}</div>
                    </div>
                  </div>
                  <div className="hudby-mono shrink-0 text-[13px] font-medium" style={{ color: (w?.balance || 0) > 0 ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-muted-rgb))" }}>
                    {fmt(w?.balance || 0)}
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Adjustment panel */}
      <AnimatePresence>
        {selected && (
          <motion.div
            initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="hudby-surface hudby-border mt-3 rounded-xl border p-4">
              <div className="mb-3 flex items-center justify-between">
                <span className="hudby-text-bright text-[13px] font-medium">
                  Adjust: {selected.full_name || selected.email}
                </span>
                <button onClick={() => { setSelected(null); setFeedback(null); }} className="hudby-muted hover:hudby-text">
                  <X size={15} />
                </button>
              </div>

              {/* Mode toggle */}
              <div className="mb-3 flex gap-2">
                <button
                  onClick={() => setMode("add")}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-2 text-[13px] font-medium transition-colors"
                  style={mode === "add" ? {
                    borderColor: "rgb(var(--hudby-success-rgb))",
                    background: "rgba(var(--hudby-success-rgb),0.08)",
                    color: "rgb(var(--hudby-success-rgb))",
                  } : { borderColor: "rgb(var(--hudby-border-rgb))", color: "rgb(var(--hudby-muted-rgb))" }}
                >
                  <Plus size={14} /> Add
                </button>
                <button
                  onClick={() => setMode("remove")}
                  className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border py-2 text-[13px] font-medium transition-colors"
                  style={mode === "remove" ? {
                    borderColor: "rgb(var(--hudby-danger-rgb))",
                    background: "rgba(var(--hudby-danger-rgb),0.08)",
                    color: "rgb(var(--hudby-danger-rgb))",
                  } : { borderColor: "rgb(var(--hudby-border-rgb))", color: "rgb(var(--hudby-muted-rgb))" }}
                >
                  <Minus size={14} /> Remove
                </button>
              </div>

              {/* Amount */}
              <div className="mb-2.5">
                <label className="hudby-muted mb-1 block text-[11px] font-medium uppercase tracking-wider">Amount (USD)</label>
                <input
                  type="number" min="0" step="0.01"
                  value={amount} onChange={(e) => setAmount(e.target.value)}
                  placeholder="0.00"
                  className="hudby-border hudby-surface-2 hudby-text hudby-mono w-full rounded-lg border px-3 py-2 text-[14px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
                />
              </div>

              {/* Description */}
              <div className="mb-3">
                <label className="hudby-muted mb-1 block text-[11px] font-medium uppercase tracking-wider">Description (optional)</label>
                <input
                  value={description} onChange={(e) => setDescription(e.target.value)}
                  placeholder="Reason for adjustment..."
                  className="hudby-border hudby-surface-2 hudby-text w-full rounded-lg border px-3 py-2 text-[13px] focus:outline-none focus:border-[rgb(var(--hudby-accent-rgb))]"
                />
              </div>

              {/* Feedback */}
              <AnimatePresence>
                {feedback && (
                  <motion.div
                    initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
                    className="mb-3 flex items-center gap-2 rounded-lg p-2.5 text-[12px]"
                    style={feedback.type === "success" ? {
                      background: "rgba(var(--hudby-success-rgb),0.08)",
                      color: "rgb(var(--hudby-success-rgb))",
                    } : {
                      background: "rgba(var(--hudby-danger-rgb),0.08)",
                      color: "rgb(var(--hudby-danger-rgb))",
                    }}
                  >
                    {feedback.type === "success" ? <Check size={14} /> : <AlertCircle size={14} />}
                    {feedback.message}
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Submit */}
              <button
                onClick={submit} disabled={busy || !amount || parseFloat(amount) <= 0}
                className="w-full rounded-lg py-2.5 text-[13px] font-semibold text-white transition-all disabled:opacity-40"
                style={{ background: mode === "add"
                  ? "linear-gradient(135deg, rgb(var(--hudby-success-rgb)), rgb(16,185,129))"
                  : "linear-gradient(135deg, rgb(var(--hudby-danger-rgb)), rgb(220,38,38))" }}
              >
                {busy ? "Processing..." : `${mode === "add" ? "Add" : "Remove"} ${amount ? `$${parseFloat(amount).toFixed(2)}` : ""}`}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}