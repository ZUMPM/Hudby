import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { Search, Wallet, ShieldCheck, Loader2, ArrowRight, Check } from "lucide-react";
import { base44 } from "@/api/base44Client";
import AffiliateAdmin from "@/components/hudby/AffiliateAdmin";

export default function Admin() {
  const [user, setUser] = useState(null);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [adjusting, setAdjusting] = useState(null); // user id being adjusted
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);
  const [flash, setFlash] = useState(null); // { id, msg }
  const [tab, setTab] = useState("credits");

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
    loadUsers();
  }, []);

  const loadUsers = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await base44.functions.invoke("adjustCredits", { action: "list_users" });
      setUsers(res.data?.users || []);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to load users");
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return users;
    return users.filter((u) =>
      [u.full_name, u.email].some((v) => String(v || "").toLowerCase().includes(q))
    );
  }, [users, search]);

  const addCredits = async (u) => {
    const dollars = parseFloat(amount);
    if (!dollars || isNaN(dollars) || dollars === 0) return;
    setAdjusting(u.id);
    setError(null);
    try {
      const res = await base44.functions.invoke("adjustCredits", {
        user_id: u.id,
        amount_cents: Math.round(dollars * 100),
        description: note.trim() || undefined,
      });
      const newBalance = res.data?.new_balance;
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, balance: newBalance ?? x.balance } : x)));
      setFlash({ id: u.id, msg: `Added ${Math.abs(dollars).toFixed(2)} credits — new balance ${((newBalance ?? 0) / 100).toFixed(2)} credits` });
      setAmount("");
      setNote("");
      setTimeout(() => setFlash((f) => (f?.id === u.id ? null : f)), 4000);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to adjust credits");
    } finally {
      setAdjusting(null);
    }
  };

  if (user && user.role !== "admin") {
    return (
      <div className="flex h-full items-center justify-center px-6">
        <div className="max-w-sm text-center">
          <ShieldCheck size={32} className="hudby-muted mx-auto mb-3" />
          <h2 className="hudby-text-bright text-[16px] font-semibold">Admin access required</h2>
          <p className="hudby-muted mt-2 text-[13px]">Only workspace admins can manage this area.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="hudby-scroll h-full overflow-y-auto px-6 py-6 md:px-10">
      <div className="mx-auto max-w-3xl">
        {/* Tabs */}
        <div className="mb-6 flex items-center gap-1 rounded-xl border p-1 w-fit" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)", background: "rgba(var(--hudby-surface-3-rgb),0.4)" }}>
          <TabBtn active={tab === "credits"} onClick={() => setTab("credits")}>Credits</TabBtn>
          <TabBtn active={tab === "affiliate"} onClick={() => setTab("affiliate")}>Affiliate</TabBtn>
        </div>

        {tab === "affiliate" ? (
          <AffiliateAdmin />
        ) : (
          <>
            <div className="mb-6">
              <h1 className="hudby-text-bright text-[22px] font-semibold tracking-tight">User credits</h1>
              <p className="hudby-muted mt-1 text-[13px]">Search for a user by name or email, then add credits to their wallet.</p>
            </div>

            {/* Search */}
            <div className="hudby-surface hudby-border mb-4 flex items-center gap-2 rounded-xl border px-3 py-2">
              <Search size={15} className="hudby-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search by name or email..."
                className="hudby-text-bright flex-1 bg-transparent text-[13.5px] outline-none placeholder:hudby-muted"
              />
              {loading && <Loader2 size={14} className="hudby-muted animate-spin" />}
            </div>

            {error && (
              <div className="mb-4 rounded-lg p-3 text-[12.5px]" style={{ background: "rgba(var(--hudby-danger-rgb),0.08)", color: "rgb(var(--hudby-danger-rgb))" }}>
                {error}
              </div>
            )}

            {/* User list */}
            <div className="space-y-2.5">
              {filtered.map((u) => (
                <motion.div
                  key={u.id}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="hudby-surface hudby-border rounded-xl border p-4 transition-colors hover:bg-[rgb(var(--hudby-surface-2-rgb))]"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[12px] font-semibold text-white"
                        style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
                        {(u.full_name?.[0] || u.email?.[0] || "U").toUpperCase()}
                      </div>
                      <div className="min-w-0">
                        <div className="hudby-text-bright text-[14px] font-semibold truncate">
                          {u.full_name || u.email?.split("@")[0] || "Unknown"}
                        </div>
                        <div className="hudby-muted truncate text-[12px]">{u.email || "—"}</div>
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      {u.role === "admin" && (
                        <span className="rounded-full px-2 py-0.5 text-[10.5px] font-medium"
                          style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-rgb))" }}>
                          Admin
                        </span>
                      )}
                      <span className="hudby-muted flex items-center gap-1 text-[12px]">
                        <Wallet size={12} /> {((u.balance || 0) / 100).toFixed(2)} cr
                      </span>
                    </div>
                  </div>

                  {/* Add credits row */}
                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    <div className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5" style={{ borderColor: "rgb(var(--hudby-border-rgb))" }}>
                      <span className="hudby-muted text-[11px]">cr</span>
                      <input
                        type="number"
                        step="0.01"
                        value={adjusting === u.id ? amount : ""}
                        onChange={(e) => { setAmount(e.target.value); setAdjusting(u.id); }}
                        placeholder="0.00"
                        className="hudby-text-bright w-20 bg-transparent text-[12.5px] outline-none placeholder:hudby-muted"
                      />
                    </div>
                    <input
                      value={adjusting === u.id ? note : ""}
                      onChange={(e) => { setNote(e.target.value); setAdjusting(u.id); }}
                      placeholder="Note (optional)"
                      className="hudby-text hudby-surface-2 hudby-border min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-[12.5px] outline-none placeholder:hudby-muted"
                    />
                    <button
                      onClick={() => addCredits(u)}
                      disabled={adjusting === u.id ? (!amount || parseFloat(amount) <= 0) : false}
                      className="hudby-glass-btn px-3 py-1.5 text-[12px]"
                    >
                      {adjusting === u.id ? <Loader2 size={13} className="animate-spin" /> : <ArrowRight size={13} />}
                      Add credits
                    </button>
                  </div>

                  {flash?.id === u.id && (
                    <div className="mt-2 flex items-center gap-1.5 text-[12px]" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                      <Check size={13} /> {flash.msg}
                    </div>
                  )}
                </motion.div>
              ))}

              {!loading && filtered.length === 0 && (
                <div className="hudby-muted py-10 text-center text-[13px]">
                  {search ? "No users match your search." : "No users found."}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`relative rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${active ? "hudby-text-bright" : "hudby-muted hover:hudby-text"}`}
      style={active ? { background: "rgba(var(--hudby-accent-rgb),0.12)", boxShadow: "inset 0 0 0 1px rgba(var(--hudby-accent-rgb),0.25)" } : {}}
    >
      {children}
    </button>
  );
}