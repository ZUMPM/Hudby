import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Wallet, ArrowUpRight, AlertCircle, Receipt, TrendingDown, Sparkles, Link as LinkIcon,
  Trash2, Loader2, Check,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import LinkProjectsManager from "@/components/hudby/LinkProjectsManager";
import UsageBreakdownChart from "@/components/hudby/UsageBreakdownChart";
import { useT } from "@/lib/i18n";

const WHOP_BILLING_URL = "https://whop.com/@me/settings/orders/";

export default function Settings() {
  const t = useT();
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
          <h1 className="hudby-text-bright text-2xl font-semibold tracking-tight">{t("settings.title")}</h1>
          <p className="hudby-muted mt-1 text-[13.5px]">{t("settings.subtitle")}</p>
        </div>

        {/* Credit balance + Usage breakdown — single card */}
        <motion.div
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          className="hudby-surface hudby-border relative overflow-hidden rounded-xl border p-5"
        >
          <div className="flex items-start justify-between">
            <div>
              <div className="hudby-muted flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider">
                <Wallet size={13} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                {t("settings.creditBalance")}
              </div>
              <div className="mt-2 flex items-baseline gap-2">
                <span className="text-[34px] font-semibold tracking-tight" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                  {(balanceCents / 100).toFixed(2)}
                </span>
                <span className="hudby-muted text-[14px] font-medium">{t("settings.creditsRemaining")}</span>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <div className="hudby-muted flex items-center justify-end gap-1 text-[10.5px] font-medium uppercase tracking-wider">
                  <TrendingDown size={11} /> {t("settings.used")}
                </div>
                <div className="hudby-text-bright text-[15px] font-semibold">{(totalSpent / 100).toFixed(2)}</div>
              </div>
              <div className="text-right">
                <div className="hudby-muted flex items-center justify-end gap-1 text-[10.5px] font-medium uppercase tracking-wider">
                  <Sparkles size={11} /> {t("settings.added")}
                </div>
                <div className="hudby-text-bright text-[15px] font-semibold">{(totalCredits / 100).toFixed(2)}</div>
              </div>
            </div>
          </div>
          <UsageBreakdownChart />
        </motion.div>

        {/* Low balance alert */}
        {balanceCents <= (wallet?.low_balance_threshold || 100) && (
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="mt-4 flex items-center gap-3 rounded-xl border p-3.5"
            style={{ borderColor: "rgba(var(--hudby-warning-rgb),0.3)", background: "rgba(var(--hudby-warning-rgb),0.06)" }}
          >
            <AlertCircle size={17} style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
            <div className="flex-1">
              <div className="hudby-text-bright text-[13px] font-medium">{t("settings.lowBalance")}</div>
              <div className="hudby-muted text-[12px]">{t("settings.lowBalanceDesc")}</div>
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
              <h3 className="hudby-text-bright text-[15px] font-semibold">{t("settings.billingPurchases")}</h3>
              <p className="hudby-muted text-[12.5px]">{t("settings.billingDesc")}</p>
            </div>
          </div>

          <p className="hudby-muted mt-3 text-[13px] leading-relaxed">
            {t("settings.billingBody")}
          </p>

          <a
            href={WHOP_BILLING_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hudby-glass-btn group mt-4 w-full py-3 text-[14px]"
          >
            {t("settings.viewBilling")} <ArrowUpRight size={16} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </a>
          <p className="hudby-muted mt-2 text-center text-[11.5px]">
            {t("settings.billingHint")}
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
              <h3 className="hudby-text-bright text-[15px] font-semibold">{t("settings.documentation")}</h3>
              <p className="hudby-muted text-[12.5px]">{t("settings.docsDesc")}</p>
            </div>
          </div>
          <div className="mt-4">
            <LinkProjectsManager />
          </div>
        </motion.div>

        {/* Delete account */}
        <DeleteAccountSection />
      </div>
    </div>
  );
}

function DeleteAccountSection() {
  const [showConfirm, setShowConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [done, setDone] = useState(false);

  const handleDelete = async () => {
    setDeleting(true);
    try {
      await base44.functions.invoke("adminAction", { action: "self_delete_data" });
      setDone(true);
      setTimeout(() => {
        base44.auth.logout();
        window.location.href = "/";
      }, 2000);
    } catch (e) {
      setDeleting(false);
      setShowConfirm(false);
    }
  };

  if (done) {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
        className="hudby-surface hudby-border mt-4 rounded-xl border p-5 text-center">
        <Check size={24} className="mx-auto mb-2" style={{ color: "rgb(var(--hudby-success-rgb))" }} />
        <h3 className="hudby-text-bright text-[15px] font-semibold">Your data has been deleted</h3>
        <p className="hudby-muted mt-1 text-[13px]">Redirecting...</p>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className="mt-4 rounded-xl border p-5"
      style={{ borderColor: "rgba(var(--hudby-danger-rgb),0.25)", background: "rgba(var(--hudby-danger-rgb),0.04)" }}>
      <div className="flex items-center gap-2 mb-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-danger-rgb),0.1)" }}>
          <Trash2 size={15} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
        </div>
        <div>
          <h3 className="hudby-text-bright text-[15px] font-semibold">Delete Account</h3>
          <p className="hudby-muted text-[12.5px]">Permanently remove all your personal data from Hudby</p>
        </div>
      </div>
      <p className="hudby-muted mt-3 text-[13px] leading-relaxed">
        This deletes your conversations, generated code, bots, API keys, and connector connections.
        Payment and usage records are retained for compliance. This action cannot be undone.
      </p>
      {showConfirm ? (
        <div className="mt-4 flex items-center gap-3">
          <button onClick={handleDelete} disabled={deleting}
            className="flex items-center gap-2 rounded-lg bg-[rgb(var(--hudby-danger-rgb))] px-4 py-2 text-[13px] font-medium text-white disabled:opacity-50">
            {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            Yes, delete my account
          </button>
          <button onClick={() => setShowConfirm(false)} className="hudby-muted hover:hudby-text rounded-lg px-3 py-2 text-[13px] font-medium">
            Cancel
          </button>
        </div>
      ) : (
        <button onClick={() => setShowConfirm(true)}
          className="mt-4 flex items-center gap-2 rounded-lg border px-4 py-2 text-[13px] font-medium transition-colors"
          style={{ borderColor: "rgba(var(--hudby-danger-rgb),0.4)", color: "rgb(var(--hudby-danger-rgb))" }}>
          <Trash2 size={14} /> Delete my account
        </button>
      )}
    </motion.div>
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