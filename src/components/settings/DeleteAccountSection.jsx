import { Check, Trash2 } from "lucide-react";
import WhopLogo from "@/components/hudby/WhopLogo";
import AccountDeletionConfirmation from "@/components/settings/AccountDeletionConfirmation";
import useAccountDeletion from "@/components/settings/useAccountDeletion";

export default function DeleteAccountSection() {
  const deletion = useAccountDeletion();
  if (deletion.done) return (
    <section className="settings-card mt-4 rounded-2xl p-6 text-center" role="status">
      <div className="settings-accent-icon mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full"><Check size={20} /></div>
      <h3 className="hudby-text-bright text-[15px] font-semibold">Your data has been deleted</h3>
      <p className="hudby-muted mt-1 text-[13px]">Redirecting...</p>
    </section>
  );
  return (
    <section className="settings-card mt-4 rounded-2xl p-5">
      <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <div className="settings-danger-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"><Trash2 size={17} /></div>
          <div>
            <h3 className="hudby-text-bright text-[15px] font-semibold">Delete account</h3>
            <p className="hudby-muted mt-0.5 text-[12px]">Permanently remove your personal data from Hudby.</p>
          </div>
        </div>
        {!deletion.showConfirm && <button onClick={deletion.openConfirm} className="settings-danger-action h-9 shrink-0 px-4 text-[12px]"><Trash2 size={13} /> Delete account</button>}
      </div>
      <p className="hudby-muted mt-4 text-[12px] leading-relaxed">Conversations, generated code, bots, API keys and connector connections are permanently removed. Usage records and your registered email are retained for compliance. <span className="hudby-text font-medium">This cannot be undone.</span></p>
      <div className="settings-inset mt-4 flex items-start gap-2.5 rounded-xl px-3.5 py-3">
        <WhopLogo size={20} className="hudby-muted mt-1 shrink-0" />
        <p className="hudby-muted text-[12px] leading-relaxed"><span className="hudby-text font-medium">Cancel active Whop subscriptions first.</span> Deleting your account does not cancel billing or issue a refund.</p>
      </div>
      {deletion.showConfirm && <AccountDeletionConfirmation {...deletion} />}
    </section>
  );
}