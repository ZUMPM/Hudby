import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Copy, LogOut, Sparkles, TrendingUp, Cookie, Infinity as InfinityIcon, Info, BarChart3, Wallet } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { toast } from "@/components/ui/use-toast";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import WhopLogo from "@/components/hudby/WhopLogo";
import AffiliateTraffic from "@/components/hudby/AffiliateTraffic";
import { startWhopOAuth, handleWhopCallback, getValidAccessToken, clearTokens } from "@/lib/whopAuth";

export default function Affiliate() {
  const [view, setView] = useState("loading");
  const [clientId, setClientId] = useState("");
  const [portal, setPortal] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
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

  async function handleJoin() {
    if (!clientId) { setError("Affiliate program is not configured yet. Please check back shortly."); setView("error"); return; }
    setBusy(true);
    try { await startWhopOAuth(clientId, redirectUri); } catch (e) { setBusy(false); setError(e.message); setView("error"); }
  }

  function handleLogout() {
    clearTokens();
    setPortal(null);
    setView("landing");
  }

  function copyLink(url) {
    navigator.clipboard.writeText(url);
    toast({ title: "Copied!", description: "Your referral link is on your clipboard." });
  }

  return (
    <div className="hudby-bg hudby-scroll relative h-full overflow-y-auto">
      <div className="pointer-events-none absolute -top-40 right-[-10%] h-[420px] w-[420px] rounded-full blur-[120px]" style={{ background: "rgba(var(--hudby-accent-rgb),0.18)" }} />
      <div className="pointer-events-none absolute -bottom-40 left-[-10%] h-[380px] w-[380px] rounded-full blur-[120px]" style={{ background: "rgba(var(--hudby-accent-deep-rgb),0.14)" }} />
      <div className="relative z-10 flex min-h-full flex-col items-center justify-center px-5 py-8">
        <AnimatePresence mode="wait">
          {view === "loading" && (
            <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
              <div className="w-8 h-8 border-2 border-[rgba(var(--hudby-accent-rgb),0.2)] border-t-[rgb(var(--hudby-accent-rgb))] rounded-full animate-spin" />
              <p className="hudby-muted mt-4 text-[13px]">Loading your portal…</p>
            </motion.div>
          )}

          {view === "landing" && (
            <motion.div key="landing" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-xl">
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
            <motion.div key="portal" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-xl">
              <div className="hudby-surface hudby-hairline mx-auto w-full rounded-3xl border px-5 py-5 shadow-2xl">
                {/* Welcome */}
                <div className="flex items-center gap-3">
                  {portal.user?.picture ? (
                    <img src={portal.user.picture} alt="" className="h-11 w-11 rounded-full object-cover" />
                  ) : (
                    <div className="flex h-11 w-11 items-center justify-center rounded-full text-white" style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
                      {(portal.user?.username || portal.user?.name || "A")[0].toUpperCase()}
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="hudby-text-bright truncate text-[15px] font-semibold">Hello{portal.user?.name ? `, ${portal.user.name}` : ""} 👋</p>
                    <p className="hudby-muted text-[11.5px]">Welcome to the affiliate program</p>
                  </div>
                  <button onClick={handleLogout} className="hudby-muted hover:hudby-text hudby-border hudby-surface-3 ml-auto flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11.5px] transition-colors">
                    <LogOut size={12} /> Sign out of Whop
                  </button>
                </div>

                {/* Referral short link */}
                <ReferralLink portal={portal} onCopy={copyLink} />

                {/* Traffic analytics */}
                <AffiliateTraffic traffic={portal.traffic} signups={portal.signups} />

                {/* Conversion nudge */}
                <div className="mt-4 rounded-xl border p-3" style={{ borderColor: "rgba(var(--hudby-accent-rgb),0.25)", background: "rgba(var(--hudby-accent-rgb),0.06)" }}>
                  <p className="hudby-text text-[12px] leading-relaxed">
                    <span className="hudby-text-bright font-semibold">Want to see how many converted?</span> Check your affiliate dashboard on Whop for conversions and payouts.
                  </p>
                  <div className="mt-3 grid grid-cols-2 gap-2.5">
                    <a href={portal.dashboard_url || "https://whop.com/affiliates/dashboard/"} target="_blank" rel="noopener noreferrer" className="hudby-glass-btn px-3 py-2.5 text-[12.5px]">
                      <BarChart3 size={14} /> Affiliate dashboard
                    </a>
                    <a href={portal.payouts_url || "https://whop.com/home/"} target="_blank" rel="noopener noreferrer" className="hudby-glass-btn-ghost px-3 py-2.5 text-[12.5px]">
                      <Wallet size={14} /> Collect payouts
                    </a>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

          {view === "error" && (
            <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="w-full max-w-md text-center">
              <div className="hudby-surface hudby-hairline mx-auto rounded-2xl border px-7 py-8 shadow-xl">
                <p className="hudby-text-bright text-[16px] font-semibold">Something went wrong</p>
                <p className="hudby-muted mt-2 text-[13px]">{error}</p>
                <button onClick={() => { clearTokens(); setView("landing"); }} className="hudby-glass-btn-ghost mt-5 px-5 py-2.5 text-[13px]">Back to sign in</button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

function ReferralLink({ portal, onCopy }) {
  const rl = portal.referral_link;
  const short = rl ? `${window.location.origin}/r/${rl.code}` : "";
  if (!rl) {
    return (
      <div className="mt-4">
        <p className="hudby-muted mb-1.5 text-[10.5px] font-semibold uppercase tracking-wider">Your referral link</p>
        <div className="hudby-border hudby-surface-2 rounded-xl border px-3 py-3 text-[12px] hudby-muted">
          Your referral link will appear here once it's configured.
        </div>
      </div>
    );
  }
  return (
    <div className="mt-4 rounded-2xl border p-4" style={{ borderColor: "rgba(var(--hudby-accent-rgb),0.3)", background: "linear-gradient(135deg, rgba(var(--hudby-accent-rgb),0.08), rgba(var(--hudby-accent-deep-rgb),0.04))" }}>
      <p className="hudby-muted mb-2 text-[10.5px] font-semibold uppercase tracking-wider">Your referral link</p>
      <div className="hudby-text-bright hudby-mono truncate rounded-lg border px-3 py-2.5 text-[12.5px]" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)", background: "rgba(var(--hudby-surface-rgb),0.6)" }} title={short}>
        {short}
      </div>
      <button onClick={() => onCopy(short)} className="hudby-glass-btn mt-2.5 w-full py-2.5 text-[13px]">
        <Copy size={14} /> Copy link
      </button>
      <div className="hudby-muted mt-2.5 truncate text-[10.5px]" title={rl.whop_url}>
        <span className="hudby-text">Original:</span> {rl.whop_url}
      </div>
      <p className="hudby-muted mt-2 flex items-start gap-1.5 text-[10.5px] leading-relaxed">
        <Info size={11} className="mt-0.5 shrink-0" />
        <span>Use this link specifically for tracking — don't use any other link, or your clicks and signups won't be counted.</span>
      </p>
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