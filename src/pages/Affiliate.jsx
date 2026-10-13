import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Copy, Check, LogOut, Sparkles, TrendingUp, Cookie, Infinity as InfinityIcon, Users, RefreshCw, DollarSign, Activity } from "lucide-react";
import { base44 } from "@/api/base44Client";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import WhopLogo from "@/components/hudby/WhopLogo";
import { startWhopOAuth, handleWhopCallback, getValidAccessToken, clearTokens } from "@/lib/whopAuth";

export default function Affiliate() {
  const [view, setView] = useState("loading");
  const [clientId, setClientId] = useState("");
  const [portal, setPortal] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(null);
  const [tab, setTab] = useState("dashboard");
  const [payouts, setPayouts] = useState(null);
  const [loadingPayouts, setLoadingPayouts] = useState(false);
  const redirectUri = `${window.location.origin}/affiliate`;

  useEffect(() => {
    (async () => {
      let ci = "";
      try {
        const res = await base44.functions.invoke("affiliatePortal", { action: "get_config" });
        ci = res.data?.client_id || "";
        setClientId(ci);
      } catch {}

      const params = new URLSearchParams(window.location.search);
      try {
        if (params.get("code") && params.get("state")) {
          setView("loading");
          await handleWhopCallback(redirectUri);
          window.history.replaceState({}, "", "/affiliate");
          await loadPortal();
          return;
        }
        const token = await getValidAccessToken();
        if (token) await loadPortal();
        else setView("landing");
      } catch (e) {
        setError(e.message || "Something went wrong.");
        setView("error");
      }
    })();
  }, []);

  async function loadPortal() {
    setView("loading");
    try {
      const token = await getValidAccessToken();
      if (!token) { setView("landing"); return; }
      const res = await base44.functions.invoke("affiliatePortal", { action: "get_portal", access_token: token });
      if (res.data?.error) throw new Error(res.data.error);
      setPortal(res.data);
      setView("portal");
    } catch (e) {
      setError(e.message || "Failed to load your portal.");
      setView("error");
    }
  }

  async function loadPayouts() {
    if (payouts) return;
    setLoadingPayouts(true);
    try {
      const token = await getValidAccessToken();
      const res = await base44.functions.invoke("affiliatePortal", { action: "get_payouts", access_token: token });
      if (res.data?.error) throw new Error(res.data.error);
      setPayouts(res.data?.payouts || []);
    } catch (e) {
      setPayouts([]);
    } finally { setLoadingPayouts(false); }
  }

  async function handleJoin() {
    if (!clientId) { setError("Affiliate program is not configured yet. Please check back shortly."); setView("error"); return; }
    setBusy(true);
    try { await startWhopOAuth(clientId, redirectUri); } catch (e) { setBusy(false); setError(e.message); setView("error"); }
  }

  function handleLogout() {
    clearTokens();
    setPortal(null);
    setPayouts(null);
    setView("landing");
  }

  function copyLink(url, i) {
    navigator.clipboard.writeText(url);
    setCopied(i);
    setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="hudby-bg relative flex h-full flex-col items-center justify-center overflow-hidden px-5">
      <div className="pointer-events-none absolute -top-40 right-[-10%] h-[420px] w-[420px] rounded-full blur-[120px]" style={{ background: "rgba(var(--hudby-accent-rgb),0.18)" }} />
      <div className="pointer-events-none absolute -bottom-40 left-[-10%] h-[380px] w-[380px] rounded-full blur-[120px]" style={{ background: "rgba(var(--hudby-accent-deep-rgb),0.14)" }} />

      <AnimatePresence mode="wait">
        {view === "loading" && (
          <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
            <div className="w-8 h-8 border-2 border-[rgba(var(--hudby-accent-rgb),0.2)] border-t-[rgb(var(--hudby-accent-rgb))] rounded-full animate-spin" />
            <p className="hudby-muted mt-4 text-[13px]">Loading your portal…</p>
          </motion.div>
        )}

        {view === "landing" && (
          <motion.div key="landing" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="relative z-10 w-full max-w-xl">
            <div className="hudby-surface hudby-hairline mx-auto flex flex-col items-center rounded-3xl border px-8 py-10 text-center shadow-2xl">
              <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="drop-shadow-[0_0_20px_rgba(139,92,246,0.4)]">
                <HudbyLogo size={56} glow />
              </motion.div>
              <div className="mt-5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold" style={{ background: "rgba(var(--hudby-accent-rgb),0.12)", color: "rgb(var(--hudby-accent-bright-rgb))" }}>
                <Sparkles size={11} /> Partner Program
              </div>
              <h1 className="hudby-text-bright mt-4 text-[30px] font-semibold leading-tight tracking-tight">Earn 50% recurring commission for life</h1>
              <p className="hudby-muted mt-3 text-[14px] leading-relaxed">
                Refer creators to Hudby and earn half of every payment they make — forever. A 30-day cookie window means if they purchase within that first 30 days, you get 50% of their price on all future credit purchases.
              </p>
              <div className="mt-6 grid w-full grid-cols-3 gap-2.5">
                <Perk icon={<TrendingUp size={15} />} label="50% recurring" />
                <Perk icon={<Cookie size={15} />} label="30-day cookie" />
                <Perk icon={<InfinityIcon size={15} />} label="Lifetime payout" />
              </div>
              <button onClick={handleJoin} disabled={busy} className="hudby-glass-btn mt-7 w-full px-6 py-3.5 text-[15px]">
                <WhopLogo size={18} className="text-white" /> {busy ? "Redirecting…" : "Continue with Whop"}
              </button>
              <p className="hudby-muted mt-3 text-[11px]">You'll sign in with Whop to get your unique referral link.</p>
            </div>
          </motion.div>
        )}

        {view === "portal" && portal && (
          <motion.div key="portal" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="relative z-10 w-full max-w-xl">
            <div className="hudby-surface hudby-hairline mx-auto flex flex-col rounded-3xl border px-7 py-7 shadow-2xl">
              <div className="flex items-center gap-3">
                {portal.user?.picture ? (
                  <img src={portal.user.picture} alt="" className="h-12 w-12 rounded-full object-cover" />
                ) : (
                  <div className="flex h-12 w-12 items-center justify-center rounded-full text-white" style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
                    {(portal.user?.username || portal.user?.name || "A")[0].toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="hudby-muted text-[11px] font-medium uppercase tracking-wider">Welcome back</p>
                  <p className="hudby-text-bright truncate text-[17px] font-semibold">{portal.user?.name || portal.user?.username || "Partner"}</p>
                </div>
                <button onClick={handleLogout} className="hudby-muted hover:hudby-text hudby-border hudby-surface-3 ml-auto flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] transition-colors">
                  <LogOut size={12} /> Sign out
                </button>
              </div>

              {/* Tabs */}
              <div className="mt-5 flex items-center gap-1 rounded-xl border p-1" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)", background: "rgba(var(--hudby-surface-3-rgb),0.4)" }}>
                <TabButton active={tab === "dashboard"} onClick={() => setTab("dashboard")}>Dashboard</TabButton>
                <TabButton active={tab === "payouts"} onClick={() => { setTab("payouts"); loadPayouts(); }}>Payouts</TabButton>
              </div>

              {tab === "dashboard" ? (
                <DashboardTab portal={portal} copied={copied} onCopy={copyLink} />
              ) : (
                <PayoutsTab payouts={payouts} loading={loadingPayouts} />
              )}
            </div>
          </motion.div>
        )}

        {view === "error" && (
          <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative z-10 w-full max-w-md text-center">
            <div className="hudby-surface hudby-hairline mx-auto rounded-2xl border px-7 py-8 shadow-xl">
              <p className="hudby-text-bright text-[16px] font-semibold">Something went wrong</p>
              <p className="hudby-muted mt-2 text-[13px]">{error}</p>
              <button onClick={() => { clearTokens(); setView("landing"); }} className="hudby-glass-btn-ghost mt-5 px-5 py-2.5 text-[13px]">Back to sign in</button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function TabButton({ active, onClick, children }) {
  return (
    <button onClick={onClick} className={`relative flex-1 rounded-lg px-3 py-2 text-[13px] font-medium transition-colors ${active ? "hudby-text-bright" : "hudby-muted hover:hudby-text"}`}>
      {active && <motion.div layoutId="affTab" className="absolute inset-0 rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.12)", boxShadow: "inset 0 0 0 1px rgba(var(--hudby-accent-rgb),0.25)" }} transition={{ type: "spring", stiffness: 400, damping: 30 }} />}
      <span className="relative z-10">{children}</span>
    </button>
  );
}

function DashboardTab({ portal, copied, onCopy }) {
  const a = portal.affiliate || {};
  const totalClicks = (portal.links || []).reduce((s, l) => s + (l.clicks || 0), 0);
  return (
    <>
      {/* Earnings hero */}
      <div className="mt-5 rounded-2xl border p-5" style={{ borderColor: "rgba(var(--hudby-accent-rgb),0.25)", background: "linear-gradient(135deg, rgba(var(--hudby-accent-rgb),0.1), rgba(var(--hudby-accent-deep-rgb),0.04))" }}>
        <p className="hudby-muted text-[11px] font-medium uppercase tracking-wider">Total earnings</p>
        <p className="hudby-text-bright mt-1 text-[32px] font-semibold tracking-tight">${(portal.earnings || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</p>
        <p className="hudby-muted mt-1 text-[12px]">{portal.commission || 50}% recurring commission · lifetime</p>
      </div>

      {/* Stats grid */}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <Stat icon={<Users size={14} />} label="Total referrals" value={a.total_referrals_count ?? 0} />
        <Stat icon={<Activity size={14} />} label="Active members" value={a.active_members_count ?? 0} />
        <Stat icon={<RefreshCw size={14} />} label="MRR" value={`$${(a.monthly_recurring_revenue_usd || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} />
        <Stat icon={<TrendingUp size={14} />} label="Retention (90d)" value={pct(a.customer_retention_rate_ninety_days)} />
        <Stat icon={<DollarSign size={14} />} label="Revenue referred" value={`$${(a.total_revenue_usd || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`} />
        <Stat icon={<Cookie size={14} />} label="Link clicks" value={totalClicks} />
      </div>

      {/* Short links */}
      <div className="mt-5">
        <div className="mb-2 flex items-center justify-between">
          <p className="hudby-muted text-[11px] font-medium uppercase tracking-wider">Your short links</p>
          <span className="hudby-muted text-[10.5px]">redirects to Whop · tracks clicks</span>
        </div>
        <div className="hudby-scroll space-y-2 max-h-[280px] overflow-y-auto pr-1">
          {(portal.links || []).length ? portal.links.map((l, i) => {
            const short = `${window.location.origin}/r/${l.code}`;
            return (
              <div key={i} className="hudby-border hudby-surface-2 rounded-xl border px-3 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="hudby-text hudby-mono flex-1 truncate text-[12px]">{short}</span>
                  <button onClick={() => onCopy(short, i)} className="hudby-muted hover:hudby-text flex items-center gap-1 rounded-md px-2 py-1 text-[11px] transition-colors">
                    {copied === i ? <><Check size={12} style={{ color: "rgb(var(--hudby-success-rgb))" }} /> Copied</> : <><Copy size={12} /> Copy</>}
                  </button>
                </div>
                <div className="hudby-muted mt-1 flex items-center gap-2 text-[10.5px]">
                  <span className="truncate">{l.label} → {l.whop_url}</span>
                  <span className="ml-auto shrink-0 rounded-full px-1.5 py-0.5" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)", color: "rgb(var(--hudby-accent-bright-rgb))" }}>{l.clicks || 0} clicks</span>
                </div>
              </div>
            );
          }) : (
            <div className="hudby-border hudby-surface-2 rounded-xl border px-3 py-3 text-[12px] hudby-muted">
              Your referral link will appear here once your account is fully provisioned.
            </div>
          )}
        </div>
      </div>
    </>
  );
}

function PayoutsTab({ payouts, loading }) {
  return (
    <div className="mt-5">
      <div className="mb-2 flex items-center justify-between">
        <p className="hudby-muted text-[11px] font-medium uppercase tracking-wider">Payout history</p>
        <span className="hudby-muted text-[10.5px]">from Whop</span>
      </div>
      {loading ? (
        <div className="space-y-2">
          {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.06)" }} />)}
        </div>
      ) : payouts && payouts.length ? (
        <div className="space-y-2">
          {payouts.map((p) => (
            <div key={p.id} className="hudby-border hudby-surface-2 flex items-center gap-3 rounded-xl border px-3 py-2.5">
              <div className="min-w-0 flex-1">
                <p className="hudby-text text-[13px] font-medium">${(p.amount || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} <span className="hudby-muted text-[11px] uppercase">{p.currency || "usd"}</span></p>
                <p className="hudby-muted text-[11px]">{fmtDate(p.created_at)}{p.method ? ` · ${p.method}` : ""}</p>
              </div>
              <PayoutBadge status={p.status} />
            </div>
          ))}
        </div>
      ) : (
        <div className="hudby-border hudby-surface-2 rounded-xl border px-3 py-6 text-center">
          <p className="hudby-muted text-[12px]">No payouts yet.</p>
          <p className="hudby-muted mt-1 text-[11px]">Your earnings will be available to withdraw via Whop once you reach the payout threshold.</p>
        </div>
      )}
    </div>
  );
}

function Stat({ icon, label, value }) {
  return (
    <div className="hudby-border hudby-surface-2 rounded-xl border px-3 py-2.5">
      <div className="hudby-muted flex items-center gap-1.5 text-[10.5px] font-medium uppercase tracking-wider">{icon} {label}</div>
      <p className="hudby-text-bright mt-1 text-[17px] font-semibold tracking-tight">{value}</p>
    </div>
  );
}

function Perk({ icon, label }) {
  return (
    <div className="hudby-border hudby-surface-2 flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center">
      <span style={{ color: "rgb(var(--hudby-accent-bright-rgb))" }}>{icon}</span>
      <span className="hudby-text text-[11px] font-medium leading-tight">{label}</span>
    </div>
  );
}

function PayoutBadge({ status }) {
  const map = {
    succeeded: { c: "rgb(var(--hudby-success-rgb))", b: "rgba(var(--hudby-success-rgb),0.12)" },
    paid: { c: "rgb(var(--hudby-success-rgb))", b: "rgba(var(--hudby-success-rgb),0.12)" },
    in_review: { c: "rgb(var(--hudby-warning-rgb))", b: "rgba(var(--hudby-warning-rgb),0.12)" },
    processing: { c: "rgb(var(--hudby-warning-rgb))", b: "rgba(var(--hudby-warning-rgb),0.12)" },
    failed: { c: "rgb(var(--hudby-danger-rgb))", b: "rgba(var(--hudby-danger-rgb),0.12)" },
    reversed: { c: "rgb(var(--hudby-danger-rgb))", b: "rgba(var(--hudby-danger-rgb),0.12)" },
  };
  const s = (status || "").toLowerCase();
  const style = map[s] || { c: "rgb(var(--hudby-muted-rgb))", b: "rgba(var(--hudby-muted-rgb),0.12)" };
  return <span className="shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-medium capitalize" style={{ color: style.c, background: style.b }}>{s || "pending"}</span>;
}

function pct(v) {
  const n = Number(String(v).replace(/[^\d.]/g, ""));
  return Number.isFinite(n) ? `${n}%` : "—";
}
function fmtDate(d) {
  if (!d) return "";
  try { return new Date(d).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" }); } catch { return ""; }
}