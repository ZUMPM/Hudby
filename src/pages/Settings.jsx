import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Wallet, ArrowUpRight, AlertCircle, Receipt, TrendingDown, Sparkles, Link as LinkIcon,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import LinkProjectsManager from "@/components/hudby/LinkProjectsManager";
import UsageBreakdownChart from "@/components/hudby/UsageBreakdownChart";

const WHOP_BILLING_URL = "https://whop.com/@me/settings/orders/";

export default function Settings() {
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState(null);

  useEffect(() => {
    (async () => {
      try {
        const page = await base44.entities.Wallet.filter({}, { limit: 1 }).catch(() => ({ items: [] }));
        setWallet(page.items?.[0] || null);
      } finally { setLoading(false); }
    })();
  }, []);

  if (loading) return <SettingsSkeleton />;

  const balanceCents = wallet?.balance || 0;
  const totalSpent = wallet?.total_spent || 0;
  const totalCredits = wallet?.total_credits || 0;

  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-6 py-8 lg:px-8">
        <div className="mb-6">
          <h1 className="hudby-text-bright text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="hudby-muted mt-1 text-[13.5px]">Manage your credits, billing, and account</p>
        </div>

        {/* Credit balance + Usage breakdown */}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="hudby-surface hudby-border relative overflow-hidden rounded-xl border p-5"
          >
            <div className="hudby-muted flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider">
              <Wallet size={13} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              Credit Balance
            </div>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-[34px] font-semibold tracking-tight" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                {(balanceCents / 100).toFixed(2)}
              </span>
              <span className="hudby-muted text-[14px] font-medium">credits remaining</span>
            </div>

            {/* Usage breakdown */}
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="hudby-surface-2 rounded-lg p-3">
                <div className="hudby-muted flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider">
                  <TrendingDown size={12} /> Credits Used
                </div>
                <div className="mt-1 text-[18px] font-semibold hudby-text-bright">{(totalSpent / 100).toFixed(2)}</div>
              </div>
              <div className="hudby-surface-2 rounded-lg p-3">
                <div className="hudby-muted flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider">
                  <Sparkles size={12} /> Total Added
                </div>
                <div className="mt-1 text-[18px] font-semibold hudby-text-bright">{(totalCredits / 100).toFixed(2)}</div>
              </div>
            </div>
          </motion.div>
          <UsageBreakdownChart />
        </div>

        {/* Low balance alert */}
        {balanceCents <= (wallet?.low_balance_threshold || 100) && (
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="mt-4 flex items-center gap-3 rounded-xl border p-3.5"
            style={{ borderColor: "rgba(var(--hudby-warning-rgb),0.3)", background: "rgba(var(--hudby-warning-rgb),0.06)" }}
          >
            <AlertCircle size={17} style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
            <div className="flex-1">
              <div className="hudby-text-bright text-[13px] font-medium">Low balance</div>
              <div className="hudby-muted text-[12px]">Add credits to keep your requests flowing.</div>
            </div>
          </motion.div>
        )}

        {/* Billing & Purchases */}
        <motion.div
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="hudby-surface hudby-border mt-4 rounded-xl border p-5"
        >
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
              <Receipt size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </div>
            <div>
              <h3 className="hudby-text-bright text-[15px] font-semibold">Billing & Purchases</h3>
              <p className="hudby-muted text-[12.5px]">View your payment history, receipts, and manage subscriptions</p>
            </div>
          </div>

          <p className="hudby-muted mt-3 text-[13px] leading-relaxed">
            Your purchases and billing are managed securely through Whop. Visit your billing portal to view past payments, download receipts, and manage your subscriptions.
          </p>

          <a
            href={WHOP_BILLING_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hudby-glass-btn group mt-4 w-full py-3 text-[14px]"
          >
            View Billing Portal <ArrowUpRight size={16} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </a>
          <p className="hudby-muted mt-2 text-center text-[11.5px]">
            Opens your personal Whop billing page in a new tab
          </p>
        </motion.div>

        {/* Documentation links */}
        <motion.div
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="hudby-surface hudby-border mt-4 rounded-xl border p-5"
        >
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
              <LinkIcon size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </div>
            <div>
              <h3 className="hudby-text-bright text-[15px] font-semibold">Documentation</h3>
              <p className="hudby-muted text-[12.5px]">Link projects the AI can read during your chats</p>
            </div>
          </div>
          <div className="mt-4">
            <LinkProjectsManager />
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-4xl px-6 py-8 lg:px-8">
        <div className="mb-6 h-8 w-32 animate-pulse rounded bg-[rgba(var(--hudby-accent-rgb),0.06)]" />
        <div className="h-40 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
        <div className="mt-4 h-32 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
      </div>
    </div>
  );
}