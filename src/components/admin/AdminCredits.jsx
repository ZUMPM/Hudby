import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Search, Wallet, Loader2, ArrowRight, Check, ChevronLeft, ChevronRight } from "lucide-react";
import { base44 } from "@/api/base44Client";

export default function AdminCredits() {
  const [users, setUsers] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [adjusting, setAdjusting] = useState(null);
  const [savingId, setSavingId] = useState(null);
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState(null);
  const [flash, setFlash] = useState(null);
  const listRequest = useRef(0);

  const loadUsers = useCallback(async () => {
    const requestId = ++listRequest.current;
    setLoading(true);
    setError(null);
    try {
      const res = await base44.functions.invoke("adminAction", {
        action: "list_users", page, per_page: 25, search,
      });
      if (listRequest.current === requestId) {
        setUsers(res.data?.users || []);
        setTotal(res.data?.total || 0);
        setPages(Math.max(1, res.data?.total_pages || 1));
      }
    } catch (e) {
      if (listRequest.current === requestId) {
        setError(e?.response?.data?.error || e?.message || "Failed to load users");
      }
    } finally {
      if (listRequest.current === requestId) setLoading(false);
    }
  }, [page, search]);

  useEffect(() => { loadUsers(); }, [loadUsers]);

  const addCredits = async (u) => {
    if (savingId) return;
    const dollars = Number(amount);
    const rawCents = dollars * 100;
    const amountCents = Math.round(rawCents);
    if (!Number.isFinite(dollars) || dollars <= 0 || !Number.isSafeInteger(amountCents) ||
        amountCents <= 0 || Math.abs(rawCents - amountCents) > 1e-7) {
      setError("Enter a valid credit amount greater than zero.");
      return;
    }
    if (u.deleted || u.permanently_removed) {
      setError("Credits cannot be added to a deleted or permanently removed account.");
      return;
    }

    setSavingId(u.id);
    setError(null);
    try {
      const res = await base44.functions.invoke("adjustCredits", {
        user_id: u.id, amount_cents: amountCents,
        description: note.trim().slice(0, 500) || undefined,
      });
      const newBalance = res.data?.new_balance;
      setUsers((prev) => prev.map((x) => (x.id === u.id ? { ...x, balance: newBalance ?? x.balance } : x)));
      setFlash({ id: u.id, msg: `Added ${dollars.toFixed(2)} credits — new balance ${((newBalance ?? 0) / 100).toFixed(2)} credits` });
      setAmount("");
      setNote("");
      setAdjusting(null);
      setTimeout(() => setFlash((f) => (f?.id === u.id ? null : f)), 4000);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to adjust credits");
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div>
      <div className="mb-6">
        <h1 className="hudby-text-bright text-[22px] font-semibold tracking-tight">User credits</h1>
        <p className="hudby-muted mt-1 text-[13px]">Search for a user by name or email, then add credits to their wallet.</p>
      </div>

      <form onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch(searchDraft.trim()); }}
        className="hudby-surface hudby-border mb-4 flex items-center gap-2 rounded-xl border px-3 py-2">
        <Search size={15} className="hudby-muted" />
        <input value={searchDraft} onChange={(e) => setSearchDraft(e.target.value)}
          placeholder="Search by name, email or account ID..."
          className="hudby-text-bright flex-1 bg-transparent text-[13.5px] outline-none placeholder:hudby-muted" />
        {loading && <Loader2 size={14} className="hudby-muted animate-spin" />}
        <button type="submit" disabled={loading} className="hudby-glass-btn rounded-lg px-3 py-1.5 text-xs disabled:opacity-50">Search</button>
      </form>

      {error && (
        <div role="alert" className="mb-4 rounded-lg p-3 text-[12.5px]" style={{ background: "rgba(var(--hudby-danger-rgb),0.08)", color: "rgb(var(--hudby-danger-rgb))" }}>{error}</div>
      )}

      <div className="space-y-2.5">
        {users.map((u) => {
          const isSaving = savingId === u.id;
          const isUnavailable = u.deleted || u.permanently_removed;
          const enteredAmount = adjusting === u.id ? Number(amount) : 0;
          const canSubmit = Number.isFinite(enteredAmount) && enteredAmount > 0 &&
            Number.isSafeInteger(Math.round(enteredAmount * 100)) &&
          Math.abs(enteredAmount * 100 - Math.round(enteredAmount * 100)) <= 1e-7 &&
          !savingId && !isUnavailable;
          return (
            <motion.div key={u.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}
              className="hudby-surface hudby-border rounded-xl border p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[12px] font-semibold text-white"
                    style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
                    {(u.full_name?.[0] || u.email?.[0] || "U").toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="hudby-text-bright text-[14px] font-semibold truncate">{u.full_name || u.email?.split("@")[0] || "Unknown"}</div>
                    <div className="hudby-muted truncate text-[12px]">{u.email || "—"}</div>
                  </div>
                </div>
                <span className="hudby-muted flex shrink-0 items-center gap-1 text-[12px]"><Wallet size={12} /> {((u.balance || 0) / 100).toFixed(2)} cr</span>
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5" style={{ borderColor: "rgb(var(--hudby-border-rgb))" }}>
                  <span className="hudby-muted text-[11px]">cr</span>
                  <input type="number" min="0.01" step="0.01" inputMode="decimal"
                    value={adjusting === u.id ? amount : ""}
                    onChange={(e) => {
                      if (adjusting !== u.id) setNote("");
                      setAmount(e.target.value);
                      setAdjusting(u.id);
                    }}
                    disabled={!!savingId || isUnavailable}
                    placeholder="0.00" aria-label={`Credit amount for ${u.email || u.id}`}
                    className="hudby-text-bright w-20 bg-transparent text-[12.5px] outline-none placeholder:hudby-muted disabled:opacity-50" />
                </div>
                <input value={adjusting === u.id ? note : ""}
                  onChange={(e) => {
                    if (adjusting !== u.id) setAmount("");
                    setNote(e.target.value);
                    setAdjusting(u.id);
                  }}
                  disabled={!!savingId || isUnavailable}
                  maxLength={500} placeholder="Note (optional)" aria-label={`Adjustment note for ${u.email || u.id}`}
                  className="hudby-text hudby-surface-2 hudby-border min-w-0 flex-1 rounded-lg border px-2.5 py-1.5 text-[12.5px] outline-none placeholder:hudby-muted disabled:opacity-50" />
                <button type="button" onClick={() => addCredits(u)} disabled={!canSubmit}
                  className="hudby-glass-btn inline-flex items-center gap-1.5 px-3 py-1.5 text-[12px] disabled:cursor-not-allowed disabled:opacity-40">
                  {isSaving ? <Loader2 size={13} className="animate-spin" /> : <ArrowRight size={13} />}
                  {isSaving ? "Adding…" : "Add credits"}
                </button>
              </div>
              {isUnavailable && <p className="hudby-muted mt-2 text-[11px]">Credits are unavailable for this account.</p>}
              {flash?.id === u.id && (
                <div role="status" className="mt-2 flex items-center gap-1.5 text-[12px]" style={{ color: "rgb(var(--hudby-success-rgb))" }}><Check size={13} /> {flash.msg}</div>
              )}
            </motion.div>
          );
        })}
        {!loading && users.length === 0 && (
          <div className="hudby-muted py-10 text-center text-[13px]">{search ? "No users match your search." : "No users found."}</div>
        )}
      </div>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <span className="hudby-muted text-xs">Showing {users.length ? (page - 1) * 25 + 1 : 0}–{Math.min(page * 25, total)} of {total.toLocaleString()} users</span>
        <div className="flex items-center gap-2">
          <button disabled={page <= 1 || loading || !!savingId} onClick={() => setPage((value) => value - 1)}
            className="hudby-glass-btn flex items-center gap-1 rounded-lg px-3 py-2 text-xs disabled:opacity-40"><ChevronLeft size={13} />Previous</button>
          <span className="hudby-muted text-xs">{page} / {pages}</span>
          <button disabled={page >= pages || loading || !!savingId} onClick={() => setPage((value) => value + 1)}
            className="hudby-glass-btn flex items-center gap-1 rounded-lg px-3 py-2 text-xs disabled:opacity-40">Next<ChevronRight size={13} /></button>
        </div>
      </div>
    </div>
  );
}
