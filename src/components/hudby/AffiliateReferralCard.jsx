import { useState } from "react";
import { Copy, Check, Info, Link2 } from "lucide-react";
import { toast } from "@/components/ui/use-toast";

export default function AffiliateReferralCard({ link }) {
  const [copied, setCopied] = useState(false);

  if (!link) {
    return (
      <div className="affiliate-referral-card affiliate-referral-empty hudby-surface-2 hudby-border hudby-muted rounded-2xl border px-4 py-3 text-[12px]">
        Your referral link will appear here once it's configured.
      </div>
    );
  }

  const short = `${window.location.origin}/r/${link.code}`;
  const copy = () => {
    navigator.clipboard.writeText(short);
    setCopied(true);
    toast({ title: "Link copied", description: "Your referral link is ready to share." });
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      className="affiliate-referral-card rounded-2xl border p-4"
      style={{
        borderColor: "rgb(var(--hudby-accent-rgb) / 0.35)",
        background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb) / 0.14), rgb(var(--hudby-accent-deep-rgb) / 0.04))",
      }}
    >
      <div className="mb-2.5 flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-wider" style={{ color: "rgb(var(--hudby-accent-bright-rgb))" }}>
        <Link2 size={12} /> Your referral link
      </div>

      <div className="flex flex-col gap-2 sm:flex-row">
        <div className="hudby-surface hudby-border hudby-text-bright hudby-mono flex min-w-0 flex-1 items-center rounded-xl border px-3.5 py-3 text-[13px]">
          <span className="truncate">{short}</span>
        </div>
        <button onClick={copy} className="hudby-glass-btn shrink-0 px-6 py-3 text-[13.5px]">
          {copied ? <Check size={15} /> : <Copy size={15} />} {copied ? "Copied!" : "Copy link"}
        </button>
      </div>

      <p className="hudby-muted mt-2.5 truncate text-[11px]" title={link.whop_url}>
        <span className="hudby-text font-medium">Original:</span> <span className="hudby-mono">{link.whop_url}</span>
      </p>

      <div className="mt-2.5 flex items-start gap-2 rounded-lg px-2.5 py-2 text-[11px] leading-relaxed" style={{ background: "rgb(var(--hudby-accent-rgb) / 0.08)" }}>
        <Info size={12} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-accent-bright-rgb))" }} />
        <span className="hudby-text">Always share <span className="hudby-text-bright font-semibold">this exact link</span> — it's the only one we can track. Any other link won't count your clicks or signups.</span>
      </div>
    </div>
  );
}