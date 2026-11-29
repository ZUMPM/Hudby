import { AlertCircle, ArrowUpRight, Loader2, RefreshCw } from "lucide-react";

export default function DeletionSubscriptionNotice({
  checkingSubs,
  subscriptions,
  checkFailed,
  onRetry,
}) {
  if (checkingSubs) {
    return (
      <div role="status" className="hudby-muted flex items-center gap-2 text-[12px]">
        <Loader2 size={14} className="animate-spin" />
        Checking recurring payment history...
      </div>
    );
  }

  if (checkFailed) {
    return (
      <div role="alert" className="settings-warning-note rounded-xl p-3.5">
        <div className="flex items-center gap-2 text-[12.5px] font-semibold">
          <AlertCircle size={15} />
          Subscription status could not be verified
        </div>
        <p className="hudby-muted mt-1.5 text-[12px] leading-relaxed">
          HUDBY could not check your payment history. Review your Whop billing
          account directly and confirm that no active recurring subscription
          remains before continuing.
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="settings-action mt-2 inline-flex h-8 items-center gap-1.5 px-2.5 text-[11px]"
        >
          <RefreshCw size={12} />
          Retry subscription check
        </button>
      </div>
    );
  }

  if (!subscriptions?.has_recurring_payment_history) return null;

  return (
    <div className="settings-warning-note rounded-xl p-3.5">
      <div className="flex items-center gap-2 text-[12.5px] font-semibold">
        <AlertCircle size={15} />
        Review your recurring billing
      </div>
      <p className="hudby-muted mt-1.5 text-[12px] leading-relaxed">
        HUDBY found previous successful recurring payments. This is payment history,
        not a live subscription-status check. Review your Whop account and cancel
        any active subscription before proceeding. Deleting your account does not
        cancel billing or issue a refund.
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <a
          href="https://whop.com/@me/settings/orders/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-[12px] font-semibold underline underline-offset-2"
        >
          Open Whop billing <ArrowUpRight size={12} />
        </a>
        <button
          type="button"
          onClick={onRetry}
          className="settings-action inline-flex h-8 items-center gap-1.5 px-2.5 text-[11px]"
        >
          <RefreshCw size={12} />
          Refresh payment history
        </button>
      </div>
    </div>
  );
}
