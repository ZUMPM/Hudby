import { Check, Trash2, ArrowUpRight, Unplug } from "lucide-react";
import WhopLogo from "@/components/hudby/WhopLogo";
import AccountDeletionConfirmation from "@/components/settings/AccountDeletionConfirmation";
import useAccountDeletion from "@/components/settings/useAccountDeletion";

const WHOP_BILLING_URL = "https://whop.com/@me/settings/orders/";
const WHOP_SETTINGS_URL = "https://whop.com/@me/settings/";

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
      <p className="hudby-muted mt-4 text-[12px] leading-relaxed">Conversations, uploaded attachments, generated images and videos, saved sources and links, code, bots, API keys, connector credentials and OAuth sessions are permanently removed. Your profile name and avatar are cleared. Billing, usage and audit records are retained for compliance, with generation prompts and file metadata cleared. Your registered email is retained. <span className="hudby-text font-medium">This cannot be undone.</span></p>

      {/* Pre-deletion checklist — Whop subscriptions + connector disconnects */}
      <div className="mt-4 space-y-2.5">
        <DeletionNotice
          icon={<WhopLogo size={18} className="mt-0.5 shrink-0" />}
          title="Cancel active Whop subscriptions"
          text="Deleting your account does not cancel billing or issue a refund. Cancel any active subscriptions and turn off billing notifications in your Whop account."
          actions={[
            { label: "Cancel subscriptions", href: WHOP_BILLING_URL },
            { label: "Notification settings", href: WHOP_SETTINGS_URL },
          ]}
        />
        <DeletionNotice
          icon={<Unplug size={16} className="mt-0.5 shrink-0 hudby-muted" />}
          title="Disconnect your connectors"
          text="You cannot disconnect linked accounts from here. Log in to each connected service (Google, GitHub, Slack, etc.) and remove Hudby's access from their settings."
        />
      </div>

      {deletion.showConfirm && <AccountDeletionConfirmation {...deletion} />}
    </section>
  );
}

function DeletionNotice({ icon, title, text, actions = [] }) {
  return (
    <div className="settings-inset rounded-xl px-3.5 py-3">
      <div className="flex items-start gap-2.5">
        {icon}
        <div className="min-w-0 flex-1">
          <h4 className="hudby-text text-[12px] font-semibold">{title}</h4>
          <p className="hudby-muted mt-1 text-[12px] leading-relaxed">{text}</p>
          {actions.length > 0 && (
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {actions.map((a) => (
                <a key={a.label} href={a.href} target="_blank" rel="noopener noreferrer" className="settings-action h-7 px-2.5 text-[11px]">
                  {a.label} <ArrowUpRight size={11} />
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}