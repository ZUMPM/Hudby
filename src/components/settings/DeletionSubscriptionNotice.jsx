import { AlertCircle, ArrowUpRight, Loader2 } from "lucide-react";

export default function DeletionSubscriptionNotice({ checkingSubs, subscriptions }) {
  if (checkingSubs) return <div role="status" className="hudby-muted flex items-center gap-2 text-[12px]"><Loader2 size={14} className="animate-spin" /> Checking for active subscriptions...</div>;
  if (!subscriptions?.has_active_subscriptions) return null;
  return (
    <div className="settings-warning-note rounded-xl p-3.5">
      <div className="flex items-center gap-2 text-[12.5px] font-semibold"><AlertCircle size={15} /> Cancel your subscription first</div>
      <p className="hudby-muted mt-1.5 text-[12px] leading-relaxed">You have an active recurring subscription. Cancel it in Whop before proceeding, otherwise you may continue to be charged. Deleting your account does not cancel billing or issue a refund.</p>
      <a href="https://whop.com/@me/settings/orders/" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-[12px] font-semibold underline underline-offset-2">Open Whop billing <ArrowUpRight size={12} /></a>
    </div>
  );
}