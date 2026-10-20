import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Wallet, ArrowUpRight, AlertCircle, TrendingDown, Sparkles, Link as LinkIcon,
  Plug, Folder, KeyRound, LogOut,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import LinkProjectsManager from "@/components/hudby/LinkProjectsManager";
import UsageBreakdownChart from "@/components/hudby/UsageBreakdownChart";
import ConnectedConnectors from "@/components/settings/ConnectedConnectors";
import ProjectsPanel from "@/components/settings/ProjectsPanel";
import ApiKeysPanel from "@/components/settings/ApiKeysPanel";
import SettingsBillingPanel from "@/components/settings/SettingsBillingPanel";
import SettingsTransactionHistory from "@/components/settings/SettingsTransactionHistory";
import DeleteAccountSection from "@/components/settings/DeleteAccountSection";
import { useT } from "@/lib/i18n";

export default function Settings() {
  const t = useT();
  const { logout } = useAuth();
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
        {/* Page header */}
        <div className="mb-7">
          <h1 className="hudby-text-bright text-[26px] font-semibold tracking-tight">{t("settings.title")}</h1>
          <p className="hudby-muted mt-1 text-[13.5px]">{t("settings.subtitle")}</p>
        </div>

        {/* Credit balance + Usage breakdown — hero card */}
        <motion.div
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          className="hudby-surface hudby-border relative overflow-hidden rounded-2xl border p-6"
        >
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <div className="flex items-center gap-2.5">
                <div
                  className="flex h-9 w-9 items-center justify-center rounded-xl"
                  style={{ background: "linear-gradient(135deg, rgba(var(--hudby-accent-rgb),0.15), rgba(var(--hudby-accent-deep-rgb),0.08))" }}
                >
                  <Wallet size={16} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
                </div>
                <span className="hudby-muted text-[11px] font-semibold uppercase tracking-[0.08em]">{t("settings.creditBalance")}</span>
              </div>
              <div className="mt-2.5 flex items-baseline gap-2">
                <span className="text-[38px] font-semibold leading-none tracking-tight" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
                  {(balanceCents / 100).toFixed(2)}
                </span>
                <span className="hudby-muted text-[15px] font-medium">{t("settings.creditsRemaining")}</span>
              </div>
              <Link to="/billing" className="hudby-glass-btn group mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-[13px]">
                Buy credits <ArrowUpRight size={14} className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
              </Link>
            </div>
            <div className="flex gap-5 sm:gap-7">
              <div>
                <div className="hudby-muted flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.08em]">
                  <TrendingDown size={11} /> {t("settings.used")}
                </div>
                <div className="hudby-text-bright mt-1.5 text-[18px] font-semibold">{(totalSpent / 100).toFixed(2)}</div>
              </div>
              <div>
                <div className="hudby-muted flex items-center gap-1 text-[10.5px] font-semibold uppercase tracking-[0.08em]">
                  <Sparkles size={11} /> {t("settings.added")}
                </div>
                <div className="hudby-text-bright mt-1.5 text-[18px] font-semibold">{(totalCredits / 100).toFixed(2)}</div>
              </div>
            </div>
          </div>
          <div className="hudby-border mt-5 border-t pt-5">
            <UsageBreakdownChart />
          </div>
        </motion.div>

        {/* Low balance alert */}
        {balanceCents <= (wallet?.low_balance_threshold || 100) && (
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="mt-4 flex items-center gap-3 rounded-xl border p-3.5"
            style={{ borderColor: "rgba(var(--hudby-warning-rgb),0.3)", background: "rgba(var(--hudby-warning-rgb),0.06)" }}
          >
            <AlertCircle size={17} className="shrink-0" style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
            <div className="flex-1">
              <div className="hudby-text-bright text-[13px] font-medium">{t("settings.lowBalance")}</div>
              <div className="hudby-muted text-[12px]">{t("settings.lowBalanceDesc")}</div>
            </div>
          </motion.div>
        )}

        {/* Billing management and transaction history */}
        <div className="mt-4 grid grid-cols-1 items-stretch gap-4 md:grid-cols-2">
          <SettingsBillingPanel />
          <SettingsTransactionHistory />
        </div>

        {/* Documentation | Connectors — side by side */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.1 }}
            className="hudby-surface hudby-border flex flex-col rounded-2xl border p-5"
          >
            <SectionHeader icon={LinkIcon} title={t("settings.documentation")} subtitle={t("settings.docsDesc")} />
            <div className="mt-4 min-h-0 flex-1">
              <LinkProjectsManager />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="hudby-surface hudby-border flex flex-col rounded-2xl border p-5"
          >
            <SectionHeader icon={Plug} title="Connectors" subtitle="Services you've connected to your AI" />
            <div className="mt-4 min-h-0 flex-1">
              <ConnectedConnectors />
            </div>
          </motion.div>
        </div>

        {/* Projects + API Keys — side by side */}
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-2">
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.2 }}
            className="hudby-surface hudby-border flex flex-col rounded-2xl border p-5"
          >
            <SectionHeader icon={Folder} title="Projects" subtitle="Your webapps and code projects — click to open" />
            <div className="mt-4 min-h-0 flex-1">
              <ProjectsPanel />
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.25 }}
            className="hudby-surface hudby-border flex flex-col rounded-2xl border p-5"
          >
            <SectionHeader icon={KeyRound} title="API Keys" subtitle="Manage your API keys — delete to revoke" />
            <div className="mt-4 min-h-0 flex-1">
              <ApiKeysPanel />
            </div>
          </motion.div>
        </div>

        {/* Log out */}
        <motion.div
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
          className="hudby-surface hudby-border mt-4 flex items-center justify-between rounded-2xl border p-5"
        >
          <div className="flex items-center gap-3">
            <div
              className="flex h-9 w-9 items-center justify-center rounded-xl"
              style={{ background: "rgba(var(--hudby-accent-rgb),0.09)" }}
            >
              <LogOut size={16} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </div>
            <div>
              <h3 className="hudby-text-bright text-[15px] font-semibold">Log out</h3>
              <p className="hudby-muted text-[12px]">Sign out of your account on this device</p>
            </div>
          </div>
          <button onClick={() => logout(true)} className="hudby-glass-btn-ghost px-4 py-2 text-[13px]">
            Log out
          </button>
        </motion.div>

        {/* Delete account */}
        <DeleteAccountSection />
      </div>
    </div>
  );
}

function SectionHeader({ icon: Icon, title, subtitle }) {
  return (
    <div className="flex items-center gap-2.5">
      <div
        className="flex h-9 w-9 items-center justify-center rounded-xl"
        style={{ background: "linear-gradient(135deg, rgba(var(--hudby-accent-rgb),0.15), rgba(var(--hudby-accent-deep-rgb),0.08))" }}
      >
        <Icon size={16} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
      </div>
      <div>
        <h3 className="hudby-text-bright text-[15px] font-semibold">{title}</h3>
        <p className="hudby-muted text-[12px]">{subtitle}</p>
      </div>
    </div>
  );
}

function SettingsSkeleton() {
  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-5xl px-6 py-8 lg:px-8">
        <div className="mb-7 h-8 w-32 animate-pulse rounded bg-[rgba(var(--hudby-accent-rgb),0.06)]" />
        <div className="h-48 animate-pulse rounded-2xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
        <div className="mt-4 h-32 animate-pulse rounded-2xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
        <div className="mt-4 grid grid-cols-2 gap-4">
          <div className="h-40 animate-pulse rounded-2xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
          <div className="h-40 animate-pulse rounded-2xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />
        </div>
      </div>
    </div>
  );
}