import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Wallet, ArrowUpRight, Loader2, Check, X, Sparkles, Calendar,
  Info, Download, FileText, XCircle, Gift, RefreshCw, ChevronLeft, ChevronRight,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useT } from "@/lib/i18n";

const QUICK_AMOUNTS = [5, 10, 25, 50, 100];
const WHOP_BILLING_URL = "https://whop.com/@me/settings/orders/";
const TX_PAGE_SIZE = 20;

export default function Billing() {
  const t = useT();
  const FREQUENCIES = [
    { id: "one_time", label: t("billing.oneTime") },
    { id: "weekly", label: t("billing.weekly") },
    { id: "monthly", label: t("billing.monthly") },
    { id: "annual", label: t("billing.annual") },
  ];
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState(null);
  const [transactions, setTransactions] = useState([]);
  const [txPage, setTxPage] = useState(0);
  const [txCursors, setTxCursors] = useState([null]);
  const [hasMore, setHasMore] = useState(false);
  const [pageLoading, setPageLoading] = useState(false);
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
        base44.entities.Transaction.filter({}, { sort: "-created_date", limit: TX_PAGE_SIZE }).catch(() => ({ items: [] })),
      ]);
      setWallet(walletPage.items?.[0] || null);
      setTransactions(txnsPage.items || []);
      setTxPage(0);
      setTxCursors([null, txnsPage.next_cursor || null]);
      setHasMore(!!txnsPage.has_more);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("status") === "success") {
      setSuccess(true);
      window.history.replaceState({}, "", "/billing");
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
  const valid = amountNum >= 5 && amountNum <= 2000;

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

  const goToPage = async (pageIndex) => {
    if (pageLoading || pageIndex < 0) return;
    if (pageIndex > 0 && !txCursors[pageIndex]) return;
    setPageLoading(true);
    try {
      const cursor = txCursors[pageIndex];
      const page = await base44.entities.Transaction.filter(
        {}, { sort: "-created_date", limit: TX_PAGE_SIZE, cursor }
      );
      setTransactions(page.items || []);
      setTxPage(pageIndex);
      setHasMore(!!page.has_more);
      if (page.next_cursor) {
        setTxCursors(prev => {
          const next = [...prev];
          while (next.length <= pageIndex + 1) next.push(null);
          next[pageIndex + 1] = page.next_cursor;
          return next;
        });
      }
    } catch {}
    setPageLoading(false);
  };

  const exportCSV = () => {
    const headers = ["Date", "Type", "Description", "Amount (credits)", "Status"];
    const rows = transactions.map(tx => [
      tx.created_date ? new Date(tx.created_date).toISOString() : "",
      tx.type || "",
      tx.description || "",
      ((tx.amount || 0) / 100).toFixed(4),
      tx.status || "",
    ]);
    const csv = [headers, ...rows].map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hudby-transactions-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading) return <BillingSkeleton />;

  const balanceCents = wallet?.balance || 0;
  const balanceCredits = balanceCents / 100;

  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 lg:px-8">
        {/* Header */}
        <div className="mb-6">
          <h1 className="hudby-text-bright text-2xl font-semibold tracking-tight">{t("billing.title")}</h1>
          <p className="hudby-muted mt-1 text-[13.5px]">{t("billing.subtitle")}</p>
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
                <div className="hudby-text-bright text-[13px] font-medium">{t("billing.paymentReceived")}</div>
                <div className="hudby-muted text-[12px]">{t("billing.paymentReceivedDesc")}</div>
              </div>
              <Loader2 size={14} className="animate-spin hudby-muted" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Two columns — purchase + transaction history, aligned height */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 items-stretch">
          {/* Purchase credits panel */}
          <div className="hudby-surface hudby-border rounded-xl border p-5">
            {/* Credit balance */}
            <div className="flex items-start justify-between">
              <div>
                <div className="hudby-muted flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider">
                  <Wallet size={13} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                  {t("billing.currentBalance")}
                </div>
                <div className="mt-2 flex items-baseline gap-2">
                  <span className="text-[32px] font-semibold tracking-tight" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                    {balanceCredits.toFixed(2)}
                  </span>
                  <span className="hudby-muted text-[14px] font-medium">{t("billing.credits")}</span>
                </div>
              </div>
              <button
                onClick={load}
                className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
                title="Refresh"
              >
                <RefreshCw size={15} />
              </button>
            </div>

            {/* $1 = 1 credit note */}
            <p className="hudby-muted mt-3 text-[12.5px] leading-relaxed">
              $1 USD = 1 credit. Usage rarely exceeds 1 credit per response — usually a micro fraction of a credit for things like chat.
            </p>

            <h3 className="hudby-text-bright mt-5 text-[15px] font-semibold">{t("billing.purchaseCredits")}</h3>

            {/* Amount input */}
            <div className="mt-4">
              <label className="hudby-muted mb-1.5 block text-[12px] font-medium">{t("billing.amount")}</label>
              <div className="flex items-center gap-2">
                <div className="hudby-surface-2 hudby-border flex items-center rounded-lg border px-3 flex-1">
                  <span className="hudby-muted text-[15px] font-medium">$</span>
                  <input
                    type="number"
                    min="5"
                    max="2000"
                    step="0.01"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="hudby-text hudby-surface-2 w-full bg-transparent px-1.5 py-2.5 text-[15px] font-medium focus:outline-none"
                    placeholder="10.00"
                  />
                </div>
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {QUICK_AMOUNTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => setAmount(String(a))}
                    className={`px-3 py-1.5 text-[12.5px] ${amountNum === a ? "hudby-glass-btn" : "hudby-glass-btn-ghost"}`}
                  >
                    ${a}
                  </button>
                ))}
              </div>
              {amountNum > 0 && !valid && (
                <p className="mt-1.5 text-[12px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>
                  {t("billing.amountError")}
                </p>
              )}
            </div>

            {/* Frequency */}
            <div className="mt-5">
              <label className="hudby-muted mb-1.5 block text-[12px] font-medium">{t("billing.billingFrequency")}</label>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {FREQUENCIES.map((f) => (
                  <button
                    key={f.id}
                    onClick={() => setFrequency(f.id)}
                    className={`flex items-center justify-center gap-1.5 px-3 py-2 text-[12.5px] ${frequency === f.id ? "hudby-glass-btn" : "hudby-glass-btn-ghost"}`}
                  >
                    {f.id !== "one_time" && <Calendar size={12} />}
                    {f.label}
                  </button>
                ))}
              </div>
              {frequency !== "one_time" && (
                <p className="hudby-muted mt-1.5 flex items-center gap-1 text-[11.5px]">
                  <Info size={11} />
                  {t("billing.recurringHint")}
                </p>
              )}
            </div>

            {/* Summary — no multiplier shown */}
            <div className="hudby-border mt-5 border-t pt-4">
              <div className="flex items-center justify-between py-1">
                <span className="hudby-muted text-[13px]">{t("billing.totalCharge")}</span>
                <span className="hudby-text-bright hudby-mono text-[15px] font-semibold">${amountNum.toFixed(2)}</span>
              </div>
              <div className="flex items-center justify-between py-1">
                <span className="hudby-muted text-[13px]">{t("billing.frequency")}</span>
                <span className="hudby-text text-[13px] font-medium capitalize">{FREQUENCIES.find(f => f.id === frequency)?.label}</span>
              </div>
            </div>

            {/* Checkout button */}
            <button onClick={handleCheckout} disabled={!valid || checkoutLoading} className="hudby-glass-btn group mt-5 w-full py-3 text-[14px]">
              {checkoutLoading ? (
                <><Loader2 size={16} className="animate-spin" /> {t("billing.creatingCheckout")}</>
              ) : (
                <>{t("billing.checkout")} <ArrowUpRight size={16} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" /></>
              )}
            </button>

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

          {/* The purchase panel determines the desktop row height. */}
          <div className="relative min-w-0">
          <div className="hudby-surface hudby-border flex h-[560px] min-h-0 flex-col overflow-hidden rounded-xl border p-4 lg:absolute lg:inset-0 lg:h-auto">
            {/* Header with buttons */}
            <div className="flex items-center justify-between gap-2">
              <h3 className="hudby-text-bright text-[14px] font-semibold">{t("billing.transactionHistory")}</h3>
              <div className="flex items-center gap-1.5">
                <button
                  onClick={exportCSV}
                  disabled={!transactions.length}
                  className="hudby-glass-btn-ghost flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px] disabled:opacity-40"
                  title="Export transactions as CSV"
                >
                  <Download size={12} /> Export
                </button>
                <a
                  href={WHOP_BILLING_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="hudby-glass-btn-ghost flex items-center gap-1.5 px-2.5 py-1.5 text-[11.5px]"
                  title="View your Whop receipts"
                >
                  <FileText size={12} /> Receipts
                </a>
              </div>
            </div>

            {/* Scrollable transaction list */}
            <div className="hudby-scroll mt-3 min-h-0 flex-1 overflow-y-auto pr-1">
              {transactions.length ? (
                <div className="space-y-0.5">
                  {transactions.map((tx) => (
                    <div key={tx.id} className="hudby-border flex items-center justify-between border-b py-2.5 last:border-0">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg"
                          style={{ background: (tx.amount || 0) >= 0 ? "rgba(var(--hudby-success-rgb),0.1)" : "rgba(var(--hudby-accent-rgb),0.08)" }}>
                          <Wallet size={12} style={{ color: (tx.amount || 0) >= 0 ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-accent-rgb))" }} />
                        </div>
                        <div>
                          <div className="hudby-text text-[12.5px] font-medium capitalize">{(tx.type || "").replace(/_/g, " ")}</div>
                          <div className="hudby-muted text-[11px]">{formatDate(tx.created_date)}</div>
                        </div>
                      </div>
                      <div className={`hudby-mono text-[13px] font-medium ${(tx.amount || 0) >= 0 ? "text-[rgb(var(--hudby-success-rgb))]" : "hudby-text"}`}>
                        {(tx.amount || 0) >= 0 ? "+" : "-"}{fmtCredits(Math.abs(tx.amount || 0) / 100)} cr
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center py-8 text-center">
                  <div className="hudby-muted mb-2 flex h-10 w-10 items-center justify-center rounded-full hudby-surface-3">
                    <Wallet size={18} />
                  </div>
                  <p className="hudby-text text-[13px] font-medium">{t("billing.noTransactions")}</p>
                  <p className="hudby-muted mt-0.5 text-[12px]">{t("billing.noTransactionsDesc")}</p>
                </div>
              )}
            </div>

            {/* Page navigation + cancel subscriptions */}
            <div className="hudby-border mt-3 border-t pt-3">
              <div className="mb-2 flex items-center justify-between">
                <button
                  onClick={() => goToPage(txPage - 1)}
                  disabled={txPage === 0 || pageLoading}
                  className="hudby-glass-btn-ghost flex items-center gap-1 px-3 py-1.5 text-[12px] disabled:opacity-30"
                >
                  <ChevronLeft size={13} /> Prev
                </button>
                <span className="hudby-muted text-[11.5px] font-medium">
                  {pageLoading ? "Loading…" : `Page ${txPage + 1}`}
                </span>
                <button
                  onClick={() => goToPage(txPage + 1)}
                  disabled={!hasMore || pageLoading}
                  className="hudby-glass-btn-ghost flex items-center gap-1 px-3 py-1.5 text-[12px] disabled:opacity-30"
                >
                  Next <ChevronRight size={13} />
                </button>
              </div>
              <a
                href={WHOP_BILLING_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="hudby-muted hover:text-[rgb(var(--hudby-danger-rgb))] flex w-full items-center justify-center gap-1.5 py-1.5 text-[12px] transition-colors"
              >
                <XCircle size={13} /> Cancel subscriptions
              </a>
            </div>
          </div>
          </div>
        </div>

        {/* Affiliate promo */}
        <div className="hudby-surface hudby-border mt-4 flex flex-col items-start gap-3 rounded-xl border p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
              <Gift size={18} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </div>
            <div>
              <div className="hudby-text-bright text-[14px] font-semibold">Earn with the Hudby Affiliate Program</div>
              <p className="hudby-muted text-[12.5px]">Get 50% recurring commission on every referral, for life.</p>
            </div>
          </div>
          <Link to="/affiliate" className="hudby-glass-btn group flex items-center gap-1.5 px-4 py-2.5 text-[13px]">
            Join Affiliate Program <ArrowUpRight size={14} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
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
                  <span className="hudby-text-bright text-[14px] font-semibold">{t("billing.completePayment")}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => { setCheckoutUrl(null); load(); }}
                    className="hudby-muted hover:hudby-text flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
                  >
                    <Check size={13} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> {t("billing.ivePaid")}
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <div className="h-96 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
          <div className="h-96 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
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

function fmtCredits(c) {
  const a = Math.abs(c);
  if (a >= 1) return c.toFixed(2);
  if (a >= 0.01) return c.toFixed(4);
  return c.toFixed(6);
}