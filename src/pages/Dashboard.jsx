import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import {
  Wallet, Activity, KeyRound, TrendingUp, Clock, ArrowUpRight, Zap, AlertCircle,
} from "lucide-react";
import { base44 } from "@/api/base44Client";
import AdminCreditPanel from "@/components/hudby/AdminCreditPanel";

export default function Dashboard() {
  const [loading, setLoading] = useState(true);
  const [wallet, setWallet] = useState(null);
  const [stats, setStats] = useState({ conversations: 0, apiKeys: 0, requests: 0, tokens: 0, spend: 0 });
  const [recentTxns, setRecentTxns] = useState([]);
  const [recentUsage, setRecentUsage] = useState([]);
  const [user, setUser] = useState(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      base44.auth.me().then(setUser).catch(() => {});
      try {
        const [walletPage, convPage, keysPage, usagePage, txnsPage] = await Promise.all([
          base44.entities.Wallet.filter({}, { limit: 1 }).catch(() => ({ items: [] })),
          base44.entities.Conversation.count({ status: { $ne: "deleted" } }).catch(() => 0),
          base44.entities.ApiKey.count({ status: "active" }).catch(() => 0),
          base44.entities.UsageRecord.filter({}, { sort: "-created_date", limit: 5 }).catch(() => ({ items: [] })),
          base44.entities.Transaction.filter({}, { sort: "-created_date", limit: 5 }).catch(() => ({ items: [] })),
        ]);
        setWallet(walletPage.items?.[0] || null);
        setStats({
          conversations: typeof convPage === "number" ? convPage : 0,
          apiKeys: typeof keysPage === "number" ? keysPage : 0,
          requests: usagePage.items?.length || 0,
          tokens: usagePage.items?.reduce((s, u) => s + (u.total_tokens || 0), 0) || 0,
          spend: usagePage.items?.reduce((s, u) => s + (u.customer_charge_cents || 0), 0) || 0,
        });
        setRecentUsage(usagePage.items || []);
        setRecentTxns(txnsPage.items || []);
      } finally { setLoading(false); }
    })();
  }, []);

  if (loading) return <DashboardSkeleton />;

  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-6 py-8 lg:px-8">
        <PageHeader title="Dashboard" subtitle="Your account overview and real-time activity" />

        {/* Stat cards */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <StatCard icon={Wallet} label="Balance" value={wallet ? formatMoney(wallet.balance || 0) : "$0.00"} accent />
          <StatCard icon={Activity} label="API Requests" value={formatNum(stats.requests)} />
          <StatCard icon={KeyRound} label="Active Keys" value={formatNum(stats.apiKeys)} />
          <StatCard icon={TrendingUp} label="Tokens Used" value={formatNum(stats.tokens)} />
        </div>

        {/* Low balance alert */}
        {wallet && wallet.balance <= (wallet.low_balance_threshold || 100) && (
          <motion.div
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
            className="mt-4 flex items-center gap-3 rounded-xl border p-3.5"
            style={{ borderColor: "rgba(var(--hudby-warning-rgb),0.3)", background: "rgba(var(--hudby-warning-rgb),0.06)" }}
          >
            <AlertCircle size={17} style={{ color: "rgb(var(--hudby-warning-rgb))" }} />
            <div className="flex-1">
              <div className="hudby-text-bright text-[13px] font-medium">Low balance</div>
              <div className="hudby-muted text-[12px]">Add funds to keep your API requests flowing.</div>
            </div>
          </motion.div>
        )}

        {/* Two columns */}
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {/* Recent transactions */}
          <Panel title="Recent Transactions" action={{ label: "View all", to: "/billing" }}>
            {recentTxns.length ? (
              <div className="space-y-1">
                {recentTxns.map((t) => (
                  <div key={t.id} className="hudby-border flex items-center justify-between border-b py-2.5 last:border-0">
                    <div className="flex items-center gap-2.5">
                      <TxnIcon type={t.type} />
                      <div>
                        <div className="hudby-text text-[13px] font-medium capitalize">{t.type.replace(/_/g, " ")}</div>
                        <div className="hudby-muted text-[11px]">{formatDate(t.created_date)}</div>
                      </div>
                    </div>
                    <div className={`hudby-mono text-[13px] font-medium ${(t.amount || 0) >= 0 ? "text-[rgb(var(--hudby-success-rgb))]" : "hudby-text"}`}>
                      {(t.amount || 0) >= 0 ? "+" : ""}{formatMoney(Math.abs(t.amount || 0))}
                    </div>
                  </div>
                ))}
              </div>
            ) : <EmptyState label="No transactions yet" hint="Top up your balance to get started" />}
          </Panel>

          {/* Recent API activity */}
          <Panel title="Recent API Activity" action={{ label: "View docs", to: "/docs" }}>
            {recentUsage.length ? (
              <div className="space-y-1">
                {recentUsage.map((u) => (
                  <div key={u.id} className="hudby-border flex items-center justify-between border-b py-2.5 last:border-0">
                    <div className="flex items-center gap-2.5">
                      <div className={`h-2 w-2 rounded-full ${u.status === "success" ? "bg-[rgb(var(--hudby-success-rgb))]" : "bg-[rgb(var(--hudby-danger-rgb))]"}`} />
                      <div>
                        <div className="hudby-text text-[13px] font-medium">{u.model}</div>
                        <div className="hudby-muted text-[11px]">{formatDate(u.created_date)} · {u.total_tokens || 0} tokens</div>
                      </div>
                    </div>
                    <div className="hudby-muted flex items-center gap-1 text-[11px]">
                      <Clock size={11} /> {u.latency_ms ? `${u.latency_ms}ms` : "—"}
                    </div>
                  </div>
                ))}
              </div>
            ) : <EmptyState label="No API activity yet" hint="Make your first API request to see usage here" />}
          </Panel>
        </div>

        {/* Admin credit management */}
        {user?.role === "admin" && <AdminCreditPanel />}
      </div>
    </div>
  );
}

function PageHeader({ title, subtitle }) {
  return (
    <div className="mb-6">
      <h1 className="hudby-text-bright text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="hudby-muted mt-1 text-[13.5px]">{subtitle}</p>
    </div>
  );
}

function StatCard({ icon: Icon, label, value, accent }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
      className="hudby-surface hudby-border relative overflow-hidden rounded-xl border p-4"
    >
      <div className="hudby-muted flex items-center gap-2 text-[11.5px] font-medium uppercase tracking-wider">
        <Icon size={13} style={accent ? { color: "rgb(var(--hudby-accent-rgb))" } : undefined} />
        {label}
      </div>
      <div className={`mt-2 text-[22px] font-semibold tracking-tight ${accent ? "text-[rgb(var(--hudby-accent-rgb))]" : "hudby-text-bright"}`}>
        {value}
      </div>
    </motion.div>
  );
}

function Panel({ title, action, children }) {
  return (
    <div className="hudby-surface hudby-border rounded-xl border p-4">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="hudby-text-bright text-[14px] font-semibold">{title}</h3>
        {action && (
          <a href={`#${action.to}`} onClick={() => { window.location.hash = ""; }}
            className="hudby-muted hover:hudby-text flex items-center gap-1 text-[12px] transition-colors">
            {action.label} <ArrowUpRight size={12} />
          </a>
        )}
      </div>
      {children}
    </div>
  );
}

function EmptyState({ label, hint }) {
  return (
    <div className="flex flex-col items-center justify-center py-8 text-center">
      <div className="hudby-muted mb-2 flex h-10 w-10 items-center justify-center rounded-full hudby-surface-3">
        <Zap size={18} />
      </div>
      <p className="hudby-text text-[13px] font-medium">{label}</p>
      <p className="hudby-muted mt-0.5 text-[12px]">{hint}</p>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="hudby-scroll h-full overflow-y-auto">
      <div className="mx-auto max-w-6xl px-6 py-8 lg:px-8">
        <div className="mb-6 h-8 w-40 animate-pulse rounded bg-[rgba(var(--hudby-accent-rgb),0.06)]" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {[0,1,2,3].map((i) => <div key={i} className="h-24 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />)}
        </div>
        <div className="mt-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
          {[0,1].map((i) => <div key={i} className="h-48 animate-pulse rounded-xl bg-[rgba(var(--hudby-accent-rgb),0.04)]" />)}
        </div>
      </div>
    </div>
  );
}

function TxnIcon({ type }) {
  const isPositive = (["top_up", "promotional_credit", "manual_adjustment", "refund", "reversal", "reservation_release"]).includes(type);
  return (
    <div className={`flex h-7 w-7 items-center justify-center rounded-lg ${isPositive ? "" : ""}`}
      style={{ background: isPositive ? "rgba(var(--hudby-success-rgb),0.1)" : "rgba(var(--hudby-accent-rgb),0.08)" }}>
      <Wallet size={13} style={{ color: isPositive ? "rgb(var(--hudby-success-rgb))" : "rgb(var(--hudby-accent-rgb))" }} />
    </div>
  );
}

function formatMoney(cents) { return `$${(cents / 100).toFixed(2)}`; }
function formatNum(n) { return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : `${n}`; }
function formatDate(d) {
  if (!d) return "—";
  const date = new Date(d);
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" }) + " · " +
    date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });
}