import { AnimatePresence, motion } from "framer-motion";
import { X, Loader2, CheckCircle2, AlertCircle, Lock } from "lucide-react";
import { loadWhop } from "@whop/elements";
import { Checkout as WhopCheckout, CheckoutElement, WhopElements } from "@whop/elements-react";

export default function WhopCheckoutModal({ checkoutId, checkoutUrl, email, returnUrl, status = "paying", error = "", onComplete, onError, onClose }) {
  if (!checkoutId) return null;

  return (
    <AnimatePresence>
      <motion.div
        key="whop-checkout-modal"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3 backdrop-blur-md sm:p-6"
        onMouseDown={(event) => { if (event.target === event.currentTarget && status !== "checking") onClose?.(); }}
      >
        <motion.div
          initial={{ opacity: 0, y: 16, scale: 0.985 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 10, scale: 0.985 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="hudby-surface hudby-border relative flex max-h-[94vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        >
          <div className="hudby-border flex items-center justify-between border-b bg-[rgba(var(--hudby-accent-rgb),0.07)] px-5 py-4">
            <div>
              <div className="hudby-text-bright text-[15px] font-semibold">Complete your payment</div>
              <p className="hudby-muted mt-0.5 text-[12px]">Secure checkout powered by Whop</p>
            </div>
            {status !== "checking" && (
              <button onClick={onClose} aria-label="Close checkout" className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-white/5">
                <X size={17} />
              </button>
            )}
          </div>

          {status === "success" ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center px-6 py-12 text-center">
              <CheckCircle2 size={42} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
              <h3 className="hudby-text-bright mt-4 text-xl font-semibold">Thanks for your payment!</h3>
              <p className="hudby-muted mt-2 text-[13px]">Your Hudby Credits have been added to your balance.</p>
            </div>
          ) : status === "checking" || status === "pending" ? (
            <div className="flex min-h-[300px] flex-col items-center justify-center px-6 py-12 text-center">
              {status === "checking" ? (
                <Loader2 size={30} className="animate-spin" style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              ) : (
                <AlertCircle size={30} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              )}
              <h3 className="hudby-text-bright mt-4 text-[16px] font-semibold">{status === "checking" ? "Confirming your payment…" : "Payment submitted"}</h3>
              <p className="hudby-muted mt-2 max-w-sm text-[13px] leading-relaxed">{error || "Whop is confirming the payment. Your balance will update automatically."}</p>
              {status === "pending" && <button onClick={onClose} className="hudby-glass-btn mt-5 px-5 py-2.5 text-[13px]">Close</button>}
            </div>
          ) : (
            <div className="min-h-[420px] overflow-y-auto bg-[rgb(var(--hudby-bg-rgb))] p-3 sm:p-5">
              {error && <p className="mb-3 rounded-lg border p-3 text-[12px]" style={{ borderColor: "rgba(var(--hudby-danger-rgb),0.3)", color: "rgb(var(--hudby-danger-rgb))" }}>{error}</p>}
              <div className="mb-4 flex items-center gap-3 rounded-xl border px-4 py-3" style={{ borderColor: "rgba(var(--hudby-accent-rgb),0.28)", background: "rgba(var(--hudby-accent-rgb),0.08)" }}>
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.15)", color: "rgb(var(--hudby-accent-bright-rgb))" }}>
                  <Lock size={15} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="hudby-muted text-[10px] font-semibold uppercase tracking-[0.12em]">Hudby account email</div>
                  <div className="hudby-text-bright mt-0.5 truncate text-[13px] font-medium">{email}</div>
                </div>
                <span className="shrink-0 rounded-full border px-2 py-1 text-[10px] font-semibold" style={{ borderColor: "rgba(var(--hudby-success-rgb),0.28)", color: "rgb(var(--hudby-success-rgb))", background: "rgba(var(--hudby-success-rgb),0.08)" }}>Locked</span>
              </div>
              <WhopElements elements={loadWhop()} environment="production" appearance={{ theme: { appearance: "dark", accentColor: "#8B5CF6" } }}>
                <WhopCheckout
                  key={checkoutId}
                  checkoutConfiguration={checkoutId}
                  returnUrl={returnUrl}
                  onComplete={(completion) => {
                    if (completion?.result === "payment") onComplete?.(completion.paymentId);
                  }}
                  onError={(checkoutError) => onError?.(checkoutError?.message || "Whop could not load this checkout.")}
                  fallback={<div className="flex min-h-[360px] items-center justify-center gap-2"><Loader2 size={18} className="animate-spin" /><span className="hudby-muted text-[13px]">Loading secure checkout…</span></div>}
                >
                  <CheckoutElement buyerEmail={email} lockBuyerEmail />
                </WhopCheckout>
              </WhopElements>
              {checkoutUrl && (
                <div className="hudby-muted mt-3 text-center text-[12px]">
                  Checkout not loading? <a href={checkoutUrl} target="_blank" rel="noreferrer" className="hudby-text underline underline-offset-2">Open secure checkout in a new tab</a>.
                </div>
              )}
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
