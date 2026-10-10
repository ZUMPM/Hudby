import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Wallet, ArrowUpRight, Loader2, Check, X, Sparkles, Calendar,
  Clock, RefreshCw, Info, Zap,
} from "lucide-react";
import { base44 } from "@/api/base44Client";

const QUICK_AMOUNTS = [5, 10, 25, 50, 100];
const FREQUENCIES = [
  { id: "one_time", label: "One-time" },
  { id: "daily", label: "Daily" },
  { id: "monthly", label: "Monthly" },
  { id: "annual", label: "Annual" },
];

export default function Billing() {
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [amount, setAmount] = useState("10");
  const [frequency, setFrequency] = useState("one_time");
  const [checkoutLoading, setCheckoutLoading] = useState(false);
  const [checkoutUrl, setCheckoutUrl] = useState(null);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const pollRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [walletPage, txnsPage] = await Promise.all([
        base44.entities.Wallet.filter({}, { limit: 1 }).catch(() => ({ items: [] })),
        base44.entities.Transaction.filter({}, { sort: "-created_date", limit: 20 }).catch(() => ({ items: [] })),
      ]);
      setWallet(walletPage.items?.[0] || null);
      setTransactions(txnsPage.items || []);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Check for ?status=success redirect from Whop
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("status") === "success") {
      setSuccess(true);
      window.history.replaceState({}, "", "/billing");
      // Poll for balance update (webhook may take a few seconds)
      startPolling();
      setTimeout(() => setSuccess(false), 8000);
    }
  }, []);

  const startPolling = () => {
    const initialBalance = wallet?.balance || 0;
    let attempts = 0;
    if (pollRef.current) clearInterval(pollRef.current);
    pollRef.current = setInterval(async () => {
      attempts++;
      if (attempts > 60) { clearInterval(pollRef.current); return; }
      try {
        const page = await base44.entities.Wallet.filter({}, { limit: 1 });
        const w = page.items?.[0];
        if (w && w.balance > initialBalance) {
          setWallet(w);
          load();
          clearInterval(pollRef.current);
        }
      } catch {}
    }, 3000);
  };

  useEffect(() => () => { if (pollRef.current) clearInterval(pollRef.current); }, []);

  const amountNum = parseFloat(amount) || 0;
  const credits = amountNum;
  const valid = amountNum >= 1 && amountNum <= 2000;

  const handleCheckout = async () => {
    if (!valid || checkoutLoading) return;
    setCheckoutLoading(true);
    setError(null);
    try {
      const res = await base44.functions.invoke("createCheckout", { amount: amountNum, frequency });
      const data = res.data;
      if (data?.checkout_url) {
        setCheckoutUrl(data.checkout_url);
        startPolling();
      } else {
        setError(data?.error || "Failed to create checkout session");
      }
    } catch (err) {
      setError(err?.response?.data?.error || err.message || "Failed to create checkout");
    } finally { setCheckoutLoading(false); }
  };

  if (loading) return <BillingSkeleton />;

  const balanceCents = wallet?.balance || 0;
  const balanceCredits = balanceCents / 100;

  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 lg:px-8">
        {/* Header */}
        <div className="mb-6">
          <h1 className="hudby-text-bright text-2xl font-semibold tracking-tight">Billing</h1>
          <p className="hudby-muted mt-1 text-[13.5px]">Manage your credits and payment history</p>
        </div>

        {/* Success banner */}
        <AnimatePresence>
          {success && (
            <motion.div
              initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
              className="mb-4 flex items-center gap-3 rounded-xl border p-3.5"
              style={{ borderColor: "rgba(var(--hudby-success-rgb),0.3)", background: "rgba(var(--hudby-success-rgb),0.06)" }}
            >
              <Check size={17} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
              <div className="flex-1">
                <div className="hudby-text-bright text-[13px] font-medium">Payment received</div>
                <div className="hudby-muted text-[12px]">Your balance is being updated. This may take a few seconds.</div>
              </div>
              <Loader2 size={14} className="animate-spin hudby-muted" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Balance card */}
        <motion.div
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          className="hudby-surface hudby-border relative overflow-hidden rounded-xl border p-5"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="hudby-muted flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider">
                <Wallet size={13} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                Current Balance
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[32px] font-semibold tracking-tight" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                  {balanceCredits.toFixed(2)}
                </span>
                <span className="hudby-muted text-[14px] font-medium">credits</span>
              </div>
              <div className="hudby-muted mt-0.5 text-[13px]">${(balanceCents / 100).toFixed(2)} USD</div>
            </div>
            <button
              onClick={load}
              className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
              title="Refresh"
            >
              <RefreshCw size={15} />
            </button>
          </div>
        </motion.div>

        {/* Two columns */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-5">
          {/* Purchase panel */}
          <div className="lg:col-span-3">
            <div className="hudby-surface hudby-border rounded-xl border p-5">
              <h3 className="hudby-text-bright text-[15px] font-semibold">Purchase Credits</h3>
              <p className="hudby-muted mt-1 text-[12.5px] leading-relaxed">
                $1 = 1 credit. You're charged 25× the actual AI cost per request, so credits last longer with shorter messages.
              </p>

              {/* Amount input */}
              <div className="mt-5">
                <label className="hudby-muted mb-1.5 block text-[12px] font-medium">Amount</label>
                <div className="flex items-center gap-2">
                  <div className="hudby-surface-2 hudby-border flex items-center rounded-lg border px-3 flex-1">
                    <span className="hudby-muted text-[15px] font-medium">$</span>
                    <input
                      type="number"
                      min="1"
                      max="2000"
                      step="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="hudby-text hudby-surface-2 w-full bg-transparent px-1.5 py-2.5 text-[15px] font-medium focus:outline-none"
                      placeholder="10.00"
                    />
                  </div>
                </div>
                {/* Quick amounts */}
                <div className="mt-2 flex flex-wrap gap-2">
                  {QUICK_AMOUNTS.map((a) => (
                    <button
                      key={a}
                      onClick={() => setAmount(String(a))}
                      className={`rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors ${
                        amountNum === a
                          ? "text-white"
                          : "hudby-muted hudby-border hover:hudby-text"
                      }`}
                      style={amountNum === a ? {
                        background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))",
                        borderColor: "transparent",
                      } : undefined}
                    >
                      ${a}
                    </button>
                  ))}
                </div>
                {amountNum > 0 && !valid && (
                  <p className="mt-1.5 text-[12px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>
                    Amount must be between $1 and $2,000
                  </p>
                )}
              </div>

              {/* Frequency */}
              <div className="mt-5">
                <label className="hudby-muted mb-1.5 block text-[12px] font-medium">Billing Frequency</label>
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {FREQUENCIES.map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setFrequency(f.id)}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-[12.5px] font-medium transition-colors ${
                        frequency === f.id
                          ? "text-white"
                          : "hudby-muted hudby-border hover:hudby-text"
                      }`}
                      style={frequency === f.id ? {
                        background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))",
                        borderColor: "transparent",
                      } : undefined}
                    >
                      {f.id !== "one_time" && <Calendar size={12} />}
                      {f.label}
                    </button>
                  ))}
                </div>
                {frequency !== "one_time" && (
                  <p className="hudby-muted mt-1.5 flex items-center gap-1 text-[11.5px]">
                    <Info size={11} />
                    Credits are awarded after each successful recurring payment.
                  </p>
                )}
              </div>

              {/* Summary */}
              <div className="hudby-border mt-5 border-t pt-4">
                <div className="flex items-center justify-between py-1">
                  <span className="hudby-muted text-[13px]">You'll receive</span>
                  <span className="hudby-text-bright text-[15px] font-semibold">{credits.toFixed(2)} credits</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="hudby-muted text-[13px]">Total charge</span>
                  <span className="hudby-text-bright hudby-mono text-[15px] font-semibold">${amountNum.toFixed(2)}</span>
                </div>
                <div className="flex items-center justify-between py-1">
                  <span className="hudby-muted text-[13px]">Frequency</span>
                  <span className="hudby-text text-[13px] font-medium capitalize">{FREQUENCIES.find(f => f.id === frequency)?.label}</span>
                </div>
              </div>

              {/* Checkout button */}
              <motion.button
                whileTap={{ scale: 0.98 }}
                onClick={handleCheckout}
                disabled={!valid || checkoutLoading}
                className="mt-5 flex w-full items-center justify-center gap-2 rounded-lg py-3 text-[14px] font-semibold text-white transition-shadow disabled:opacity-40"
                style={{
                  background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))",
                  boxShadow: valid && !checkoutLoading ? "0 4px 18px -4px rgba(124,58,237,0.5)" : "none",
                }}
              >
                {checkoutLoading ? (
                  <><Loader2 size={16} className="animate-spin" /> Creating checkout...</>
                ) : (
                  <>Checkout <ArrowUpRight size={16} /></>
                )}
              </motion.button>

              {error && (
                <p className="mt-2.5 rounded-lg border p-2.5 text-[12.5px]" style={{
                  borderColor: "rgba(var(--hudby-danger-rgb),0.3)",
                  background: "rgba(var(--hudby-danger-rgb),0.06)",
                  color: "rgb(var(--hudby-danger-rgb))",
                }}>
                  {error}
                </p>
              )}
            </div>
          </div>

          {/* Transaction history */}
          <div className="lg:col-span-2">
            <div className="hudby-surface hudby-border rounded-xl border p-4">
              <h3 className="hudby-text-bright mb-3 text-[14px] font-semibold">Transaction History</h3>
              {transactions.length ? (
                <div className="space-y-0.5">
                  {transactions.map((t) => (
                    <div key={t.id} className="hudby-border flex items-center justify-between border-b py-2.5 last:border-0">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg"
                          style={{ background: (t.amount || 0) >= 0 ? "rgba(var(--hudby-success-rgb),0.1)" : "rgba(var(--hudby-accent-rgb),0.08)" }}>
                          <Wallet size={12} style={{ color: (t.amount || 0) >= 0 ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-accent-rgb))" }} />
                        </div>
                        <div>
                          <div className="hudby-text text-[12.5px] font-medium capitalize">{(t.type || "").replace(/_/g, " ")}</div>
                          <div className="hudby-muted text-[11px]">{formatDate(t.created_date)}</div>
                        </div>
                      </div>
                      <div className={`hudby-mono text-[13px] font-medium ${(t.amount || 0) >= 0 ? "text-[rgb(var(--hudby-success-rgb))]" : "hudby-text"}`}>
                        {(t.amount || 0) >= 0 ? "+" : "-"}${Math.abs(t.amount || 0).toFixed(2)}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <div className="hudby-muted mb-2 flex h-10 w-10 items-center justify-center rounded-full hudby-surface-3">
                    <Zap size={18} />
                  </div>
                  <p className="hudby-text text-[13px] font-medium">No transactions yet</p>
                  <p className="hudby-muted mt-0.5 text-[12px]">Purchase credits to get started</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Checkout modal — embedded iframe */}
      <AnimatePresence>
        {checkoutUrl && (
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
          >
            <motion.div
              initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.96, opacity: 0 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="hudby-surface hudby-border relative w-full max-w-2xl overflow-hidden rounded-2xl border shadow-2xl"
            >
              <div className="hudby-border flex items-center justify-between border-b px-4 py-3">
                <div className="flex items-center gap-2">
                  <Sparkles size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                  <span className="hudby-text-bright text-[14px] font-semibold">Complete your payment</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => { setCheckoutUrl(null); load(); }}
                    className="hudby-muted hover:hudby-text flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
                  >
                    <Check size={13} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> I've paid
                  </button>
                  <button
                    onClick={() => setCheckoutUrl(null)}
                    className="hudby-muted hover:hudby-text flex h-7 w-7 items-center justify-center rounded-md hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>
              <div className="relative" style={{ height: "70vh" }}>
                <iframe
                  src={checkoutUrl}
                  className="h-full w-full border-0"
                  title="Whop Checkout"
                  sandbox="allow-scripts allow-forms allow-popups allow-same-origin allow-top-navigation"
                />
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BillingSkeleton() {
  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 lg:px-8">
        <div className="mb-6 h-8 w-32 animate-pulse rounded bg-[rgba(var(--hudby-accent-rgb),0.06)]" />
        <div className="h-28 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-5">
          <div className="h-96 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)] lg:col-span-3" />
          <div className="h-64 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)] lg:col-span-2" />
        </div>
      </div>
    </div>
  );
}

function formatDate(d) {
  if (!d) return "—";
  const date = new Date(d);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " · " +
    date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}