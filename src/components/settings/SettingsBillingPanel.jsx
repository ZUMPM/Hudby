import { ArrowUpRight, Mail, ShieldCheck } from "lucide-react";
import WhopLogo from "@/components/hudby/WhopLogo";
import { useT } from "@/lib/i18n";

export default function SettingsBillingPanel() {
  const t = useT();
  return (
    <section className="settings-card min-w-0 rounded-2xl p-5">
      <div className="flex items-center gap-3">
        <div className="settings-accent-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"><WhopLogo size={28} /></div>
        <div>
          <h3 className="hudby-text-bright text-[15px] font-semibold">{t("settings.billingPurchases")}</h3>
          <p className="hudby-muted mt-0.5 text-[12px]">Payments managed by <span className="hudby-text font-semibold">Whop</span></p>
        </div>
      </div>
      <p className="hudby-muted mt-4 text-[12.5px] leading-relaxed">View invoices, manage payments and cancel recurring subscriptions in your Whop account.</p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <a href="https://whop.com/@me/settings/orders/" target="_blank" rel="noopener noreferrer" className="hudby-glass-btn h-9 px-3 text-[12px]">Billing &amp; invoices <ArrowUpRight size={13} /></a>
        <a href="https://whop.com/@me/settings/orders/" target="_blank" rel="noopener noreferrer" className="settings-action h-9 px-3 text-[12px]">Cancel subscriptions</a>
      </div>
      <div className="settings-divider mt-5 space-y-4 border-t pt-4">
        <div className="flex items-start gap-2.5">
          <Mail size={15} className="hudby-muted mt-0.5 shrink-0" />
          <div>
            <h4 className="hudby-text text-[12px] font-semibold">Whop notifications</h4>
            <p className="hudby-muted mt-1 text-[12px] leading-relaxed">Whop may email you about billing. Turn these off in your <a href="https://whop.com/@me/settings/" target="_blank" rel="noopener noreferrer" className="settings-accent-text font-medium underline decoration-current/30 underline-offset-2">Whop account settings</a>.</p>
          </div>
        </div>
        <div className="flex items-start gap-2.5">
          <ShieldCheck size={15} className="hudby-muted mt-0.5 shrink-0" />
          <div>
            <h4 className="hudby-text text-[12px] font-semibold">Hudby communications</h4>
            <p className="hudby-muted mt-1 text-[12px] leading-relaxed">Hudby only sends login authentication emails. All other communication and support happens on Whop, not by email.</p>
          </div>
        </div>
      </div>
    </section>
  );
}