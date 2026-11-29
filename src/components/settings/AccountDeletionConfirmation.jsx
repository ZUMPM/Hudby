import { Loader2, Trash2 } from "lucide-react";
import DeletionSubscriptionNotice from "@/components/settings/DeletionSubscriptionNotice";

export default function AccountDeletionConfirmation({ checkingSubs, subscriptions, subscriptionCheckFailed, retrySubscriptionCheck, billingConfirmed, setBillingConfirmed, confirmText, setConfirmText, error, canDelete, deleting, handleDelete, cancel }) {
  return (
    <div className="settings-divider mt-5 space-y-4 border-t pt-5">
      <DeletionSubscriptionNotice checkingSubs={checkingSubs} subscriptions={subscriptions} checkFailed={subscriptionCheckFailed} onRetry={retrySubscriptionCheck} />
      <form onSubmit={event => { event.preventDefault(); if (canDelete && !deleting) handleDelete(); }} className="settings-inset rounded-xl p-4">
        <label className="mb-4 flex items-start gap-2.5 text-[11.5px] leading-relaxed hudby-muted">
          <input type="checkbox" checked={billingConfirmed} onChange={event => setBillingConfirmed(event.target.checked)} disabled={deleting || checkingSubs} className="mt-0.5 accent-[rgb(var(--hudby-accent-rgb))]" />
          <span>I have checked my Whop billing account and understand that deleting HUDBY does not cancel subscriptions or stop recurring charges.</span>
        </label>
        <label htmlFor="delete-account-confirmation" className="hudby-text mb-2 block text-[12.5px] font-medium">To confirm, type <span className="font-mono font-semibold">DELETE</span> below.</label>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input id="delete-account-confirmation" value={confirmText} onChange={event => setConfirmText(event.target.value)} placeholder="DELETE" autoComplete="off" disabled={deleting} autoFocus className="hudby-surface hudby-text-bright settings-divider h-10 min-w-0 flex-1 rounded-lg border px-3 font-mono text-[13px] outline-none focus:border-[rgb(var(--hudby-accent-rgb))] disabled:opacity-50" />
          <button type="submit" disabled={!canDelete || deleting} className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-destructive px-4 text-[12px] font-semibold text-destructive-foreground disabled:cursor-default disabled:opacity-40">
            {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}{deleting ? "Deleting..." : "Permanently delete"}
          </button>
          <button type="button" onClick={cancel} disabled={deleting} className="settings-action h-10 shrink-0 px-3 text-[12px]">Cancel</button>
        </div>
        {error && <p role="alert" className="mt-3 text-[12px] text-destructive">{error}</p>}
      </form>
    </div>
  );
}