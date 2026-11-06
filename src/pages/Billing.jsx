import { useState, useEffect, useRef, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Wallet, ArrowUpRight, Loader2, Check, Calendar,
  Info, Gift, RefreshCw,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import TransactionHistory from "@/components/billing/TransactionHistory";
import WhopCheckoutModal from "@/components/billing/WhopCheckoutModal";
import exportTransactionCSV from "@/components/billing/exportTransactionCSV";
import { useT } from "@/lib/i18n";
import { useAuth } from "@/lib/AuthContext";

const QUICK_AMOUNTS = [5, 10, 25, 50, 100, 250, 500];
const TX_PAGE_SIZE = 20;

export default function Billing() {
  const t = useT();
  const { user } = useAuth();
  const FREQUENCIES = [
    { id: "one_time", label: t("billing.oneTime"), discount: 0 },
    { id: "weekly", label: t("billing.weekly"), discount: 5 },
    { id: "monthly", label: t("billing.monthly"), discount: 10 },
    { id: "annual", label: t("billing.annual"), discount: 15 },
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
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [checkoutSession, setCheckoutSession] = useState(null);
  const [checkoutStatus, setCheckoutStatus] = useState("paying");
  const [checkoutError, setCheckoutError] = useState("");
  const checkoutCloseTimerRef = useRef(null);

  const load = useCallback(async () => {
    try {
      const [walletPage, txnsPage] = await Promise.all([
        base44.entities.Wallet.filter({}, { limit: 1 }).catch(() => ({ items: [] })),
        base44.entities.Transaction.filter({}, { sort: "-created_date", limit: TX_PAGE_SIZE }).catch(() => ({ items: [] })),
      ]);
      setWallet(walletPage.items?.[0] || null);
      window.dispatchEvent(new CustomEvent("hudby-wallet-updated", { detail: { balance: Number(walletPage.items?.[0]?.balance || 0) } }));
      setTransactions(txnsPage.items || []);
      setTxPage(0);
      setTxCursors([null, txnsPage.next_cursor || null]);
      setHasMore(!!txnsPage.has_more);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { load(); }, [load]);

  async function confirmCheckoutPayment() {
    setCheckoutStatus("checking");
    setCheckoutError("");
    const startingBalance = checkoutSession?.startingBalance ?? wallet?.balance ?? 0;
    const expectedCreditCents = checkoutSession?.creditCents ?? Math.round(amountNum * 100);

    for (let attempt = 0; attempt < 30; attempt++) {
      try {
        const page = await base44.entities.Wallet.filter({}, { limit: 1 });
        const currentWallet = page.items?.[0];
        if (currentWallet && Number(currentWallet.balance || 0) >= startingBalance + expectedCreditCents) {
          setCheckoutStatus("success");
          setSuccess(true);
          setWallet(currentWallet);
          await load();
          if (checkoutCloseTimerRef.current) clearTimeout(checkoutCloseTimerRef.current);
          checkoutCloseTimerRef.current = setTimeout(() => setCheckoutSession(null), 2200);
          setTimeout(() => setSuccess(false), 8000);
          return;
        }
      } catch {}
      await new Promise(resolve => setTimeout(resolve, 2000));
    }
    setCheckoutStatus("pending");
    setCheckoutError("Your payment was submitted. We are still waiting for Whop to confirm it. Your credits will appear automatically once confirmed.");
  }

  // The Elements completion event only starts confirmation; the webhook remains
  // authoritative and the wallet balance confirms that credits were actually applied.
  async function handleWhopComplete() {
    await confirmCheckoutPayment();
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const paymentId = params.get("payment") || params.get("payment_id");
    const status = params.get("status");
    if (paymentId && status) {
      window.history.replaceState({}, "", "/billing");
      if (status === "failed" || status === "canceled") {
        setCheckoutError("The payment was not completed. You can try again.");
      } else {
        confirmCheckoutPayment();
      }
    }
  }, []);

  useEffect(() => () => {
    if (checkoutCloseTimerRef.current) clearTimeout(checkoutCloseTimerRef.current);
  }, []);

  const amountNum = parseFloat(amount) || 0;
  const valid = amountNum >= 5 && amountNum <= 2000;
  const selectedFrequency = FREQUENCIES.find((f) => f.id === frequency) || FREQUENCIES[0];
  const discountPercent = selectedFrequency.discount;
  const discountedAmount = Math.round(amountNum * (1 - discountPercent / 100) * 100) / 100;

  const handleCheckout = async () => {
    if (!valid || checkoutLoading) return;
    setCheckoutLoading(true);
    setError(null);
    try {
      const res = await base44.functions.invoke("createCheckout", { amount: amountNum, frequency });
      const data = res.data;
      if (!data?.checkout_url) {
        throw new Error(data?.error || "Failed to create checkout session");
      }
      const accountEmail = data.customer_email;
      if (!accountEmail || accountEmail !== user?.email) {
        throw new Error("We could not verify your Hudby account email. Please refresh your session and try again.");
      }
      if (data?.checkout_url) {
        // Embed the exact checkout configuration returned by Whop. Its session ID
        // preserves the selected amount, billing interval, and webhook metadata.
        if (!data.checkout_session_id) throw new Error("Whop did not return a checkout session.");
        setCheckoutStatus("paying");
        setCheckoutError("");
        setCheckoutSession({
          id: data.checkout_session_id,
          checkoutUrl: data.checkout_url,
          email: accountEmail,
          creditCents: Number(data.credit_cents || 0),
          startingBalance: Number(wallet?.balance || 0),
        });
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

  const exportCSV = () => exportTransactionCSV(transactions);

  if (loading) return <BillingSkeleton />;

  const balanceCents = wallet?.balance || 0;
  const balanceCredits = balanceCents / 100;

  return (
    <div className="billing-page h-full min-h-0 overflow-y-auto lg:overflow-hidden">
      <div className="mx-auto flex min-h-full max-w-6xl flex-col gap-1 px-4 py-4 sm:px-6 sm:py-5 lg:h-full lg:min-h-0 lg:px-7 lg:py-5">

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

        {/* Wallet balance — follows the shared Hudby settings-card treatment */}
        <section className="settings-card relative mb-4 shrink-0 overflow-hidden rounded-xl p-4 sm:p-5">
          <div className="pointer-events-none absolute -right-12 -top-20 h-48 w-48 rounded-full opacity-40" style={{ background: "radial-gradient(circle, rgb(var(--hudby-accent-rgb) / .22), transparent 68%)" }} />
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="mb-2 flex flex-wrap items-center gap-2">
                <span className="settings-icon-tile"><Wallet size={15} /></span>
                <span className="hudby-muted text-[10px] font-semibold uppercase tracking-[0.13em]">Hudby wallet</span>
                <span className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-semibold uppercase tracking-[0.08em]" style={{ color: "rgb(var(--hudby-success-rgb))", borderColor: "rgb(var(--hudby-success-rgb) / .22)", background: "rgb(var(--hudby-success-rgb) / .06)" }}>
                  <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))" }} /> Available
                </span>
              </div>
              <div className="flex flex-wrap items-baseline gap-x-2">
                <span className="hudby-text-bright hudby-mono text-[29px] font-semibold leading-none tracking-[-0.045em] sm:text-[33px]">{balanceCredits.toFixed(2)}</span>
                <span className="hudby-muted text-[12px] font-medium">Hudby Credits</span>
                <span className="hudby-muted text-[10px] sm:ml-1">1 credit = $1 USD</span>
              </div>
            </div>
            <div className="relative flex items-center justify-between gap-4 border-t pt-3 sm:justify-end sm:border-l sm:border-t-0 sm:pl-5 sm:pt-0" style={{ borderColor: "rgb(var(--hudby-border-rgb) / .7)" }}>
              <div className="sm:text-right">
                <div className="hudby-muted text-[9px] font-semibold uppercase tracking-[0.12em]">Wallet value</div>
                <div className="hudby-text-bright hudby-mono mt-0.5 text-[18px] font-semibold tracking-tight">${balanceCredits.toFixed(2)} <span className="hudby-muted text-[10px] font-medium">USD</span></div>
              </div>
              <button onClick={load} className="hudby-glass-btn-ghost flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" title="Refresh balance" aria-label="Refresh balance">
                <RefreshCw size={13} />
              </button>
            </div>
          </div>
          <div className="relative mt-3 flex items-start gap-2 border-t pt-2.5" style={{ borderColor: "rgb(var(--hudby-border-rgb) / .65)" }}>
            <Info size={12} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
            <p className="hudby-muted text-[10px] leading-relaxed">Cancel subscriptions you no longer need in <Link to="/settings?section=billing" className="hudby-text font-semibold underline decoration-current/30 underline-offset-2">Settings → Billing</Link> to avoid future charges.</p>
          </div>
        </section>
        {/* Two columns — purchase + transaction history, aligned height */}
        <div className="grid flex-none grid-cols-1 gap-4 lg:min-h-0 lg:flex-1 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:grid-rows-1 lg:overflow-hidden lg:items-stretch">
          {/* Purchase credits panel */}
          <div className="billing-purchase-panel hudby-surface hudby-border min-h-[320px] overflow-y-auto rounded-xl border p-4 sm:p-5 lg:min-h-0 lg:p-5">
            <h3 className="hudby-text-bright mt-0 text-[15px] font-semibold">{t("billing.purchaseCredits")}</h3>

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
              <div className="mt-2 grid grid-cols-7 gap-1.5">
                {QUICK_AMOUNTS.map((a) => (
                  <button
                    key={a}
                    onClick={() => setAmount(String(a))}
                    style={{ color: amountNum === a ? "#fff" : "rgb(var(--hudby-text-rgb))" }}
                    className={`min-w-0 whitespace-nowrap rounded-lg px-1 py-2.5 text-[10px] leading-tight sm:py-3 sm:text-[11px] ${amountNum === a ? "hudby-glass-btn" : "hudby-glass-btn-ghost"}`}
                  >
                    + ${a.toLocaleString("en-US")}
                  </button>
                ))}
              </div>
              {amountNum > 0 && !valid && (
                <p className="mt-1.5 text-[12px]" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>
                  {t("billing.amountError")}
                </p>
              )}
            </div>

            {/* Compact billing frequency selector */}
            <div className="mt-5 w-full sm:w-[55%]">
              <label className="hudby-muted mb-2 block text-[12px] font-medium">{t("billing.billingFrequency")}</label>
              <div className="grid grid-cols-4 gap-1 pt-1">
                {FREQUENCIES.map((f) => (
                  <div key={f.id} className="relative min-w-0">
                    <button
                      onClick={() => setFrequency(f.id)}
                      style={{ color: frequency === f.id ? "#fff" : "rgb(var(--hudby-text-rgb))" }}
                      className={"flex w-full min-w-0 items-center justify-center gap-1 whitespace-nowrap px-1.5 py-2 text-[10.5px] " + (frequency === f.id ? "hudby-glass-btn" : "hudby-glass-btn-ghost")}
                    >
                      {f.id !== "one_time" && <Calendar size={10} className="shrink-0" />}
                      {f.label}
                    </button>
                    {f.discount > 0 && (
                      <span
                        className="pointer-events-none absolute -right-1.5 -top-2 z-20 rotate-[7deg] whitespace-nowrap rounded-md border px-1.5 py-[3px] text-[9px] font-bold leading-none tracking-tight shadow-lg backdrop-blur-xl"
                        style={{
                          color: "rgb(var(--hudby-success-rgb))",
                          borderColor: "rgba(var(--hudby-success-rgb),0.32)",
                          background: "rgba(var(--hudby-surface-2-rgb),0.94)",
                          boxShadow: "0 3px 10px rgba(0,0,0,0.16)",
                        }}
                      >
                        {f.discount}% off
                      </span>
                    )}
                  </div>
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
            <div className="hudby-border mt-4 border-t pt-3">
              <div className="flex items-center justify-between gap-3 py-1">
                <div className="min-w-0">
                  <span className="hudby-muted text-[13px]">{t("billing.totalCharge")}</span>
                  {discountPercent > 0 && (
                    <span className="mt-0.5 block text-[10px] font-medium" style={{ color: "rgb(var(--hudby-success-rgb))" }}>
                      {discountPercent}% discount applied every billing cycle
                    </span>
                  )}
                </div>
                <span className="flex shrink-0 items-center gap-2">
                  {discountPercent > 0 && <span className="hudby-muted hudby-mono text-[12px] line-through">${amountNum.toFixed(2)}</span>}
                  <span className="hudby-text-bright hudby-mono text-[15px] font-semibold">${discountPercent > 0 ? discountedAmount.toFixed(2) : amountNum.toFixed(2)}</span>
                </span>
              </div>
              <div className="flex items-center justify-between gap-3 py-1">
                <span className="hudby-muted text-[13px]">{t("billing.frequency")}</span>
                <span className="flex items-center gap-2 text-right">
                  <span className="hudby-text text-[13px] font-medium capitalize">{FREQUENCIES.find(f => f.id === frequency)?.label}</span>
                  {discountPercent > 0 && (
                    <span className="shrink-0 rounded-md px-1.5 py-1 text-[9px] font-semibold" style={{ color: "rgb(var(--hudby-success-rgb))", background: "rgb(var(--hudby-success-rgb) / .09)" }}>
                      {discountPercent}% off / cycle
                    </span>
                  )}
                </span>
              </div>
            </div>

            {/* Checkout button */}
            <button onClick={handleCheckout} disabled={!valid || checkoutLoading} className="hudby-glass-btn group mt-4 w-full py-2.5 text-[13px]">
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
            <TransactionHistory transactions={transactions} txPage={txPage} pageLoading={pageLoading} hasMore={hasMore} goToPage={goToPage} onExport={exportCSV} className="h-full min-h-0" />
          </div>
        </div>

        <WhopCheckoutModal
          checkoutId={checkoutSession?.id}
          email={checkoutSession?.email}
          checkoutUrl={checkoutSession?.checkoutUrl}
          returnUrl={`${window.location.origin}/billing?status=success`}
          status={checkoutStatus}
          error={checkoutError}
          onComplete={handleWhopComplete}
          onError={(message) => setCheckoutError(message)}
          onClose={() => setCheckoutSession(null)}
        />

        {/* Affiliate promotion and subscription reminder */}
        <div className="mt-3 shrink-0">
          <div className="hudby-surface hudby-border flex min-w-0 items-center justify-between gap-3 rounded-xl border px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}><Gift size={18} style={{ color: "rgb(var(--hudby-accent-rgb))" }} /></div>
              <div className="min-w-0"><div className="hudby-text-bright text-[14px] font-semibold">Earn with Hudby</div><p className="hudby-muted text-[12px]">Get 50% recurring commission for life.</p></div>
            </div>
            <Link to="/affiliate" className="hudby-glass-btn group flex shrink-0 items-center gap-1 px-3 py-2 text-[12px]">Join <ArrowUpRight size={13} /></Link>
          </div>
        </div>
      </div>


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