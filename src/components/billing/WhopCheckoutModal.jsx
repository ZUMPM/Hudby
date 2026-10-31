import { AnimatePresence, motion } from "framer-motion";
import { X, Loader2, CheckCircle2, AlertCircle, ExternalLink } from "lucide-react";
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
          className="hudby-surface hudby-border relative flex h-[94vh] max-h-[860px] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border shadow-2xl"
        >
          <div className="hudby-border flex items-center justify-between border-b bg-[rgba(var(--hudby-accent-rgb),0.07)] px-5 py-4">
            <div className="min-w-0">
              <div className="hudby-text-bright text-[15px] font-semibold">Complete your payment</div>
              <p className="hudby-muted mt-0.5 text-[12px]">Secure checkout powered by Whop</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {checkoutUrl && status !== "success" && status !== "checking" && status !== "pending" && (
                <a
                  href={checkoutUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Checkout not loading? Open secure checkout in a new tab"
                  aria-label="Open secure checkout in a new tab"
                  className="hudby-muted hover:hudby-text inline-flex items-center gap-1.5 rounded-md px-2 py-1.5 text-[11px] font-medium transition-colors hover:bg-white/5"
                >
                  <ExternalLink size={12} />
                  <span className="hidden sm:inline">Open checkout</span>
                </a>
              )}
              {status !== "checking" && (
                <button onClick={onClose} aria-label="Close checkout" className="hudby-muted hover:hudby-text flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-white/5">
                  <X size={17} />
                </button>
              )}
            </div>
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
            <div className="flex min-h-0 flex-1 flex-col overflow-y-auto bg-[#171717] p-0">
              {error && <p className="m-4 mb-0 rounded-lg border p-3 text-[12px]" style={{ borderColor: "rgba(var(--hudby-danger-rgb),0.3)", color: "rgb(var(--hudby-danger-rgb))" }}>{error}</p>}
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
                  <div className="flex min-h-[420px] w-full min-w-0 flex-1 flex-col"><CheckoutElement buyerEmail={email} lockBuyerEmail /></div>
                </WhopCheckout>
              </WhopElements>
            </div>
          )}
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}
