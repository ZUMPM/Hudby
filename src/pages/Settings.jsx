import { useState, useEffect, useRef } from "react";
import AnimatedPageTitle from "@/components/hudby/AnimatedPageTitle";
import { motion, AnimatePresence } from "framer-motion";
import { Link, useLocation } from "react-router-dom";
import {
  Wallet, ArrowUpRight, AlertCircle, TrendingDown, Sparkles, Link as LinkIcon,
  Plug, Folder, KeyRound, LogOut, LayoutDashboard, CreditCard, UserRound,
  ChevronRight, ShieldCheck, Search, X,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";
import SourceLibrary from "@/components/hudby/SourceLibrary";
import UsageBreakdownChart from "@/components/hudby/UsageBreakdownChart";
import ConnectedConnectors from "@/components/settings/ConnectedConnectors";
import ProjectsPanel from "@/components/settings/ProjectsPanel";
import ApiKeysPanel from "@/components/settings/ApiKeysPanel";
import SettingsBillingPanel from "@/components/settings/SettingsBillingPanel";
import SettingsTransactionHistory from "@/components/settings/SettingsTransactionHistory";
import DeleteAccountSection from "@/components/settings/DeleteAccountSection";
import MfaSettingsPanel from "@/components/settings/MfaSettingsPanel";
import { useT } from "@/lib/i18n";
import "./AccountHub.css";

const SECTIONS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, description: "Balance and usage" },
  { id: "billing", label: "Billing", icon: CreditCard, description: "Payments and history" },
  { id: "sources", label: "Sources", icon: LinkIcon, description: "Saved documentation" },
  { id: "connectors", label: "Connectors", icon: Plug, description: "Connected services" },
  { id: "projects", label: "Projects", icon: Folder, description: "Webapps and code" },
  { id: "developer", label: "Developer", icon: KeyRound, description: "API access" },
  { id: "security", label: "Security", icon: ShieldCheck, description: "Two-factor authentication" },
  { id: "account", label: "Account", icon: UserRound, description: "Account controls" },
];

export default function Settings() {
  const t = useT();
  const { logout } = useAuth();
  const location = useLocation();
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState(null);
  const [activeSection, setActiveSection] = useState("overview");
  const [sectionSearch, setSectionSearch] = useState("");
  const sectionSearchRef = useRef(null);

  useEffect(() => {
    const requestedSection = new URLSearchParams(location.search).get("section");
    if (requestedSection && SECTIONS.some((section) => section.id === requestedSection)) setActiveSection(requestedSection);
  }, [location.search]);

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
  const active = SECTIONS.find((section) => section.id === activeSection) || SECTIONS[0];
  const visibleSections = SECTIONS.filter((section) => `${section.label} ${section.description}`.toLowerCase().includes(sectionSearch.toLowerCase()));

  return (
    <div className="settings-page hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-5 py-7 sm:px-6 lg:px-8">
        <motion.header initial={{ opacity: 0, y: 7 }} animate={{ opacity: 1, y: 0 }} className="mb-6">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="mb-2 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.14em] hudby-muted">
                <ShieldCheck size={13} style={{ color: "rgb(var(--hudby-accent-bright-rgb))" }} />
                Workspace preferences
              </div>
              <AnimatedPageTitle text={t("settings.title")} fontSize={27} className="hudby-text-bright text-[27px] font-semibold tracking-tight" />
              <p className="hudby-muted mt-1 text-[13px]">{t("settings.subtitle")}</p>
            </div>
            <div className="flex items-center gap-2">
            <div className="settings-search hudby-border hudby-surface-2 flex items-center gap-2 rounded-xl border px-3 py-2" role="search"> <Search size={13} className="hudby-muted shrink-0" /><input ref={sectionSearchRef} value={sectionSearch} onChange={(event) => setSectionSearch(event.target.value)} onKeyDown={(event) => { if (event.key === "Escape") setSectionSearch(""); }} aria-label="Search settings sections" placeholder="Search settings…" className="hudby-search-input w-36 bg-transparent text-[11px] outline-none placeholder:text-[rgba(var(--hudby-muted-rgb),0.7)]" /> {sectionSearch ? <button type="button" onClick={() => { setSectionSearch(""); sectionSearchRef.current?.focus(); }} aria-label="Clear settings search" className="hudby-muted hover:hudby-text flex h-4 w-4 items-center justify-center rounded"><X size={11} /></button> : <span className="hudby-muted text-[9px]">Filter sections</span>} </div>
            <div className="hudby-border hudby-surface-2 flex items-center gap-2 rounded-xl border px-3 py-2 text-[11px]">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: "rgb(var(--hudby-success-rgb))", boxShadow: "0 0 9px rgb(var(--hudby-success-rgb) / .45)" }} />
              <span className="hudby-muted hidden sm:inline">Settings synced to your account</span>
            </div>
            </div>
          </div>
        </motion.header>

        <div className="settings-shell hudby-border overflow-hidden rounded-2xl border">
          <div className="settings-layout">
            <aside className="settings-nav hudby-surface-2 hudby-border" aria-label="Settings navigation">
              <div className="settings-nav-heading">
                <span>WORKSPACE</span>
                <span>{SECTIONS.length} sections</span>
              </div>
              <div className="settings-tabs hudby-scroll" role="tablist" aria-label="Settings sections" aria-orientation="vertical">
                {visibleSections.map((section) => {
                  const Icon = section.icon;
                  const selected = activeSection === section.id;
                  return (
                    <button
                      key={section.id}
                      type="button"
                      role="tab"
                      aria-selected={selected}
                      onClick={() => setActiveSection(section.id)}
                      className={`settings-tab group relative flex items-center gap-3 rounded-xl text-left transition-all ${selected ? "is-active" : ""}`}
                    >
                      <span className="settings-tab-icon"><Icon size={15} /></span>
                      <span className="settings-tab-copy min-w-0 flex-1">
                        <span className="settings-tab-label">{section.label}</span>
                        <span className="settings-tab-description">{section.description}</span>
                      </span>
                      <ChevronRight size={13} className="settings-tab-chevron" />
                    </button>
                  );
                })}
                {visibleSections.length === 0 && <p className="hudby-muted px-3 py-4 text-[10px]">No matching settings sections.</p>}
              </div>
              <div className="settings-nav-footnote">
                <ShieldCheck size={13} />
                <span>Your preferences are private to your account.</span>
              </div>
            </aside>

            <div className="settings-content hudby-surface min-h-[560px] p-4 sm:p-6 lg:p-7">
            <AnimatePresence mode="wait">
              <motion.section
                key={activeSection}
                role="tabpanel"
                initial={{ opacity: 0, y: 5 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.16 }}
              >
                <div className="mb-5 flex items-center justify-between gap-3">
                  <div>
                    <div className="settings-content-eyebrow">SETTINGS / {active.label.toUpperCase()}</div>
                    <h2 className="hudby-text-bright mt-1 text-[18px] font-semibold tracking-tight">{active.label}</h2>
                    <p className="hudby-muted mt-0.5 text-[12px]">{active.description}</p>
                  </div>
                  <span className="hudby-muted hidden items-center gap-1 text-[10px] sm:flex">
                    Settings <ChevronRight size={11} /> {active.label}
                  </span>
                </div>

                {activeSection === "overview" && (
                  <div className="space-y-4">
                    <motion.div className="settings-card relative overflow-hidden rounded-xl p-5 sm:p-6">
                      <div className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full opacity-30" style={{ background: "radial-gradient(circle, rgb(var(--hudby-accent-rgb) / .22), transparent 68%)" }} />
                      <div className="relative flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="settings-icon-tile"><Wallet size={16} /></span>
                            <span className="hudby-muted text-[10px] font-semibold uppercase tracking-[0.12em]">{t("settings.creditBalance")}</span>
                          </div>
                          <div className="mt-3 flex items-baseline gap-2">
                            <span className="text-[39px] font-semibold leading-none tracking-tight" style={{ color: "rgb(var(--hudby-accent-bright-rgb))" }}>{(balanceCents / 100).toFixed(2)}</span>
                            <span className="hudby-muted text-[13px]">{t("settings.creditsRemaining")}</span>
                          </div>
                          <Link to="/billing" className="hudby-glass-btn mt-4 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-[12px]">
                            Buy credits <ArrowUpRight size={13} />
                          </Link>
                        </div>
                        <div className="relative grid min-w-[210px] grid-cols-2 gap-3">
                          <Metric label={t("settings.used")} value={(totalSpent / 100).toFixed(2)} icon={TrendingDown} />
                          <Metric label={t("settings.added")} value={(totalCredits / 100).toFixed(2)} icon={Sparkles} />
                        </div>
                      </div>
                      <div className="settings-divider relative mt-5 border-t pt-5">
                        <UsageBreakdownChart />
                      </div>
                    </motion.div>
                    {balanceCents <= (wallet?.low_balance_threshold || 100) && (
                      <div className="flex items-center gap-3 rounded-xl border p-3.5" style={{ borderColor: "rgb(var(--hudby-warning-rgb) / .25)", background: "rgb(var(--hudby-warning-rgb) / .055)" }}>
                        <AlertCircle size={17} className="shrink-0" style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
                        <div className="min-w-0 flex-1">
                          <div className="hudby-text-bright text-[12px] font-medium">{t("settings.lowBalance")}</div>
                          <div className="hudby-muted text-[11px]">{t("settings.lowBalanceDesc")}</div>
                        </div>
                        <Link to="/billing" className="hudby-glass-btn shrink-0 px-3 py-1.5 text-[11px]">Add credits</Link>
                      </div>
                    )}
                    <div className="grid gap-3 sm:grid-cols-2">
                      <QuickLink to="/billing" icon={CreditCard} title="Billing" description="Manage your plan and payment method" onClick={() => setActiveSection("billing")} />
                      <QuickLink to="/connectors" icon={Plug} title="Browse connectors" description="Connect the tools you use every day" />
                    </div>
                  </div>
                )}

                {activeSection === "billing" && (
                  <div className="grid gap-4 xl:grid-cols-2">
                    <SettingsBillingPanel />
                    <SettingsTransactionHistory />
                  </div>
                )}
                {activeSection === "sources" && (
                  <Panel title="Sources" description="Keep links, files, text and Code references together in one reusable library." icon={LinkIcon}>
                    <SourceLibrary standalone />
                  </Panel>
                )}
                {activeSection === "connectors" && (
                  <Panel title="Connected services" description="Review the integrations currently connected to your account." icon={Plug}>
                    <ConnectedConnectors />
                    <div className="mt-4 flex justify-end">
                      <Link to="/connectors" className="hudby-glass-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px]">Explore connectors <ArrowUpRight size={12} /></Link>
                    </div>
                  </Panel>
                )}
                {activeSection === "projects" && (
                  <Panel title="Your projects" description="Open and manage your webapps and Code-mode workspaces." icon={Folder}>
                    <ProjectsPanel />
                  </Panel>
                )}
                {activeSection === "developer" && (
                  <Panel title="Developer access" description="Manage API credentials and revoke keys you no longer use." icon={KeyRound}>
                    <ApiKeysPanel />
                    <div className="mt-4 flex justify-end">
                      <Link to="/api-keys" className="hudby-glass-btn-ghost inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px]">Open API key manager <ArrowUpRight size={12} /></Link>
                    </div>
                  </Panel>
                )}
                {activeSection === "security" && (
                  <Panel title="Two-factor authentication" description="Protect sign-ins with an authenticator app and a rotating verification code." icon={ShieldCheck}>
                    <MfaSettingsPanel />
                  </Panel>
                )}
                {activeSection === "account" && (
                  <div className="space-y-4">
                    <Panel title="Session" description="Sign out of your account on this device." icon={LogOut}>
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-4 hudby-border hudby-surface-2">
                        <div>
                          <div className="hudby-text-bright text-[13px] font-medium">Sign out of HUDBY</div>
                          <p className="hudby-muted mt-0.5 text-[11px]">You can sign back in at any time.</p>
                        </div>
                        <button onClick={() => logout(true)} className="hudby-glass-btn-ghost rounded-lg px-4 py-2 text-[12px]"><LogOut size={13} /> Log out</button>
                      </div>
                    </Panel>
                    <DeleteAccountSection />
                  </div>
                )}
              </motion.section>
            </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Metric({ label, value, icon: Icon }) {
  return (
    <div className="settings-metric rounded-xl border p-3 hudby-border">
      <div className="hudby-muted flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.08em]"><Icon size={11} />{label}</div>
      <div className="hudby-text-bright mt-2 text-[18px] font-semibold tabular-nums">{value}</div>
    </div>
  );
}

function Panel({ title, description, icon: Icon, children }) {
  return (
    <div className="settings-panel settings-card rounded-xl p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-3">
        <span className="settings-icon-tile"><Icon size={15} /></span>
        <div><h3 className="hudby-text-bright text-[14px] font-semibold">{title}</h3><p className="hudby-muted mt-0.5 text-[11px]">{description}</p></div>
      </div>
      {children}
    </div>
  );
}

function QuickLink({ to, icon: Icon, title, description, onClick }) {
  const content = (
    <span className="flex items-center gap-3 rounded-xl border p-3 text-left transition-colors hudby-border hudby-surface-2 hover:bg-[rgb(var(--hudby-surface-3-rgb))]">
      <span className="settings-icon-tile"><Icon size={15} /></span>
      <span className="min-w-0 flex-1"><span className="hudby-text-bright block text-[12px] font-medium">{title}</span><span className="hudby-muted block text-[10.5px]">{description}</span></span>
      <ArrowUpRight size={13} className="hudby-muted" />
    </span>
  );
  return onClick ? <button type="button" onClick={onClick} className="w-full">{content}</button> : <Link to={to} className="block">{content}</Link>;
}

function SettingsSkeleton() {
  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-5 py-7 sm:px-6 lg:px-8">
        <div className="mb-6 h-8 w-40 animate-pulse rounded-lg bg-[rgba(var(--hudby-accent-rgb),0.07)]" />
        <div className="hudby-border hudby-surface rounded-2xl border p-5">
          <div className="h-9 w-52 animate-pulse rounded bg-[rgba(var(--hudby-accent-rgb),0.08)]" />
          <div className="mt-5 h-40 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.05)]" />
        </div>
      </div>
    </div>
  );
}
