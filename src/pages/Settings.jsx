import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Wallet, ArrowUpRight, AlertCircle, Receipt, TrendingDown, Sparkles, Link as LinkIcon,
  Trash2, Loader2, Check, XCircle, Mail, ShieldCheck, Plug, Folder,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import LinkProjectsManager from "@/components/hudby/LinkProjectsManager";
import UsageBreakdownChart from "@/components/hudby/UsageBreakdownChart";
import ConnectedConnectors from "@/components/settings/ConnectedConnectors";
import ProjectsPanel from "@/components/settings/ProjectsPanel";
import { useT } from "@/lib/i18n";

const WHOP_BILLING_URL = "https://whop.com/@me/settings/orders/";
const WHOP_SETTINGS_URL = "https://whop.com/@me/settings/";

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
      <div className="mx-auto max-w-5xl px-6 py-8 lg:px-8">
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

          {/* Compact balance summary */}
          <div className="mt-4 flex items-center justify-between rounded-lg border p-3.5" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)", background: "rgba(var(--hudby-accent-rgb),0.04)" }}>
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
                <Wallet size={16} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <div>
                <div className="hudby-muted text-[10.5px] font-medium uppercase tracking-wider">Current Balance</div>
                <div className="flex items-baseline gap-1.5">
                  <span className="text-[20px] font-semibold tracking-tight" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                    {(balanceCents / 100).toFixed(2)}
                  </span>
                  <span className="hudby-muted text-[12px] font-medium">credits</span>
                </div>
              </div>
            </div>
            <Link to="/billing" className="hudby-glass-btn group flex items-center gap-1.5 px-3.5 py-2 text-[12.5px]">
              Buy credits <ArrowUpRight size={13} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </Link>
          </div>

          {/* Action buttons */}
          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <a
              href={WHOP_BILLING_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hudby-glass-btn group flex items-center justify-center gap-1.5 py-2.5 text-[13px]"
            >
              <Receipt size={14} /> View Billing & Invoices
              <ArrowUpRight size={14} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
            </a>
            <a
              href={WHOP_BILLING_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="hudby-glass-btn-ghost flex items-center justify-center gap-1.5 py-2.5 text-[13px]"
            >
              <XCircle size={14} /> Cancel Subscriptions
            </a>
          </div>

          {/* Whop billing email statement */}
          <div className="mt-4 flex items-start gap-2.5 rounded-lg border p-3" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
            <Mail size={14} className="mt-0.5 shrink-0 hudby-muted" />
            <p className="hudby-muted text-[11.5px] leading-relaxed">
              Whop may contact you for billing-related notifications. To stop receiving these, turn them off inside your{" "}
              <a href={WHOP_SETTINGS_URL} target="_blank" rel="noopener noreferrer" className="font-medium underline" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                Whop account settings
              </a>
              .
            </p>
          </div>

          {/* Login-only communications note */}
          <div className="mt-2.5 flex items-start gap-2.5 rounded-lg border p-3" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)" }}>
            <ShieldCheck size={14} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-success-rgb))" }} />
            <p className="hudby-muted text-[11.5px] leading-relaxed">
              You will only ever receive login authentication emails from us, and messages on Whop. No other email communications exist — beyond these, no replies.
            </p>
          </div>
        </motion.div>

        {/* Documentation | Connectors — side by side, each scrollable */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Documentation */}
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="hudby-surface hudby-border flex flex-col rounded-xl border p-5"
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
            <div className="mt-4 min-h-0 flex-1">
              <LinkProjectsManager />
            </div>
          </motion.div>

          {/* Connected connectors */}
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="hudby-surface hudby-border flex flex-col rounded-xl border p-5"
          >
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
                <Plug size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
              </div>
              <div>
                <h3 className="hudby-text-bright text-[15px] font-semibold">Connectors</h3>
                <p className="hudby-muted text-[12.5px]">Services you've connected to your AI</p>
              </div>
            </div>
            <div className="mt-4 min-h-0 flex-1">
              <ConnectedConnectors />
            </div>
          </motion.div>
        </div>

        {/* Projects — webapp/code switcher */}
        <motion.div
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="hudby-surface hudby-border mt-4 rounded-xl border p-5"
        >
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
              <Folder size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </div>
            <div>
              <h3 className="hudby-text-bright text-[15px] font-semibold">Projects</h3>
              <p className="hudby-muted text-[12.5px]">Your webapps and code projects — click to open</p>
            </div>
          </div>
          <div className="mt-4">
            <ProjectsPanel />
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
  const [checkingSubs, setCheckingSubs] = useState(false);
  const [subscriptions, setSubscriptions] = useState(null);
  const [confirmText, setConfirmText] = useState("");
  const [error, setError] = useState(null);

  const WHOP_BILLING_URL = "https://whop.com/@me/settings/orders/";

  const openConfirm = async () => {
    setShowConfirm(true);
    setConfirmText("");
    setError(null);
    setCheckingSubs(true);
    try {
      const res = await base44.functions.invoke("adminAction", { action: "self_check_subscriptions" });
      setSubscriptions(res.data || { has_active_subscriptions: false, subscriptions: [] });
    } catch {
      setSubscriptions({ has_active_subscriptions: false, subscriptions: [] });
    } finally { setCheckingSubs(false); }
  };

  const handleDelete = async () => {
    if (confirmText !== "DELETE") return;
    setDeleting(true);
    setError(null);
    try {
      await base44.functions.invoke("adminAction", { action: "self_delete_data" });
      setDone(true);
      setTimeout(() => {
        base44.auth.logout();
        window.location.href = "/";
      }, 2000);
    } catch (e) {
      setError(e?.response?.data?.error || e?.message || "Failed to delete account");
      setDeleting(false);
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

  const canDelete = confirmText === "DELETE" && !checkingSubs;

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
        This deletes everything — your conversations, generated code, bots, API keys, and connector connections are permanently removed.
        We retain a record of usage and your registered email for compliance, but all sensitive data is removed from our platform.
        This action cannot be undone.
      </p>
      {showConfirm ? (
        <div className="mt-4 space-y-4">
          {/* Subscription warning */}
          {checkingSubs ? (
            <div className="flex items-center gap-2 rounded-lg border p-3" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.5)" }}>
              <Loader2 size={14} className="animate-spin hudby-muted" />
              <span className="hudby-muted text-[12.5px]">Checking for active subscriptions...</span>
            </div>
          ) : subscriptions?.has_active_subscriptions ? (
            <div className="rounded-lg border p-3.5" style={{ borderColor: "rgba(var(--hudby-warning-rgb),0.4)", background: "rgba(var(--hudby-warning-rgb),0.06)" }}>
              <div className="flex items-center gap-2 mb-1.5">
                <AlertCircle size={15} style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
                <span className="text-[13px] font-semibold" style={{ color: "rgb(var(--hudby-warning-rgb))" }}>Cancel your subscription first</span>
              </div>
              <p className="hudby-muted text-[12px] leading-relaxed">
                You have an active recurring subscription. Deleting your account does not automatically cancel billing.
                Please cancel your subscription in the Whop billing portal before proceeding, otherwise you may continue
                to be charged. This is not a refund — you must cancel separately.
              </p>
              <a href={WHOP_BILLING_URL} target="_blank" rel="noopener noreferrer"
                className="mt-2.5 inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12px] font-medium transition-colors"
                style={{ borderColor: "rgba(var(--hudby-warning-rgb),0.4)", color: "rgb(var(--hudby-warning-rgb))" }}>
                <ArrowUpRight size={13} /> Open Whop billing portal
              </a>
            </div>
          ) : null}

          {/* Type-to-confirm safety */}
          <div>
            <p className="hudby-muted text-[12.5px] mb-2">
              To confirm, type <span className="hudby-text-bright font-mono font-semibold">DELETE</span> below:
            </p>
            <input
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder="DELETE"
              className="hudby-border hudby-surface-2 hudby-text-bright w-full rounded-lg border bg-transparent px-3 py-2.5 text-[14px] font-mono outline-none placeholder:hudby-muted"
              autoFocus
            />
          </div>

          {error && (
            <div className="rounded-lg p-2.5 text-[12.5px]" style={{ background: "rgba(var(--hudby-danger-rgb),0.08)", color: "rgb(var(--hudby-danger-rgb))" }}>
              {error}
            </div>
          )}

          <div className="flex items-center gap-3">
            <button onClick={handleDelete} disabled={!canDelete || deleting}
              className="flex items-center gap-2 rounded-lg bg-[rgb(var(--hudby-danger-rgb))] px-4 py-2 text-[13px] font-medium text-white disabled:opacity-40">
              {deleting ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
              Delete my account
            </button>
            <button onClick={() => { setShowConfirm(false); setConfirmText(""); setSubscriptions(null); }}
              className="hudby-muted hover:hudby-text rounded-lg px-3 py-2 text-[13px] font-medium">
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <button onClick={openConfirm}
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