import { useEffect, useRef, useState } from "react";
import AnimatedPageTitle from "@/components/hudby/AnimatedPageTitle";
import { motion, AnimatePresence } from "framer-motion";
import { LogOut, Sparkles, TrendingUp, Cookie, Infinity as InfinityIcon, BarChart3, Wallet } from "lucide-react";
import { base44 } from "@/api/base44Client";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import WhopLogo from "@/components/hudby/WhopLogo";
import AffiliateTraffic from "@/components/hudby/AffiliateTraffic";
import AffiliateReferralCard from "@/components/hudby/AffiliateReferralCard";
import { startWhopOAuth, handleWhopCallback, getValidAccessToken, setStoredAccessToken, clearTokens } from "@/lib/whopAuth";
import { useT } from "@/lib/i18n";
import "./Affiliate.css";

export default function Affiliate() {
  const t = useT();
  const [view, setView] = useState("loading");
  const [clientId, setClientId] = useState("");
  const [portal, setPortal] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const authPopup = useRef(null);
  const isEmbedded = window.self !== window.top;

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
          const accessToken = await handleWhopCallback();
          if (window.opener && window.opener !== window) {
            window.opener.postMessage({ type: "HUDBY_WHOP_OAUTH_SUCCESS", accessToken }, window.location.origin);
            window.close();
            return;
          }
          window.history.replaceState({}, "", "/affiliate");
          await loadPortal();
          return;
        }
        const token = await getValidAccessToken();
        if (token) await loadPortal();
        else setView("landing");
      } catch (e) {
        setError(e.message || t("affiliate.somethingWentWrong"));
        setView("error");
      }
    })();
  }, []);

  useEffect(() => {
    const handleOAuthMessage = (event) => {
      if (
        event.origin !== window.location.origin ||
        event.source !== authPopup.current ||
        event.data?.type !== "HUDBY_WHOP_OAUTH_SUCCESS" ||
        typeof event.data.accessToken !== "string"
      ) return;
      authPopup.current = null;
      setStoredAccessToken(event.data.accessToken);
      loadPortal();
    };
    window.addEventListener("message", handleOAuthMessage);
    return () => window.removeEventListener("message", handleOAuthMessage);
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
      setError(e.message || t("affiliate.failedLoad"));
      setView("error");
    }
  }

  async function handleJoin() {
    if (!clientId) { setError(t("affiliate.notConfigured")); setView("error"); return; }
    setBusy(true);
    let popup = null;
    if (isEmbedded) {
      // Open synchronously from the click so browser popup blockers allow the OAuth tab.
      popup = window.open("about:blank", "_blank");
      if (!popup) {
        setBusy(false);
        setError("Your Whop embed blocked the sign-in window. Allow pop-ups for this Whop app, then try again.");
        setView("error");
        return;
      }
      authPopup.current = popup;
    }
    try {
      await startWhopOAuth({ popup });
    } catch (e) {
      if (popup && !popup.closed) popup.close();
      authPopup.current = null;
      setBusy(false);
      setError(e.message);
      setView("error");
    }
  }

  function handleLogout() {
    clearTokens();
    setPortal(null);
    setView("landing");
  }

  const isPortal = view === "portal" && portal;

  return (
    <div className="affiliate-page hudby-bg relative h-full overflow-hidden">
      <div className="affiliate-backdrop pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 right-[-10%] h-[420px] w-[420px] rounded-full blur-[120px]" style={{ background: "rgba(var(--hudby-accent-rgb),0.18)" }} />
        <div className="absolute -bottom-40 left-[-10%] h-[380px] w-[380px] rounded-full blur-[120px]" style={{ background: "rgba(var(--hudby-accent-deep-rgb),0.14)" }} />
      </div>

      <div className={`affiliate-scroll hudby-scroll relative z-10 h-full overflow-x-hidden ${isPortal ? "overflow-y-auto" : "overflow-y-hidden"}`}>
        <div className={`flex min-h-full flex-col items-center px-5 ${isPortal ? "justify-start py-8" : "justify-center"}`}>
          <AnimatePresence mode="wait">
            {view === "loading" && (
              <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-col items-center">
                <div className="w-8 h-8 border-2 border-[rgba(var(--hudby-accent-rgb),0.2)] border-t-[rgb(var(--hudby-accent-rgb))] rounded-full animate-spin" />
                <p className="hudby-muted mt-4 text-[13px]">{t("affiliate.loadingPortal")}</p>
              </motion.div>
            )}

            {view === "landing" && (
              <motion.div key="landing" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-xl">
                <div className="affiliate-card hudby-surface hudby-hairline mx-auto flex flex-col items-center rounded-3xl border px-8 py-10 text-center shadow-2xl">
                  <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
                    <HudbyLogo size={56} glow />
                  </motion.div>
                  <div className="mt-5 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11.5px] font-semibold" style={{ background: "rgba(var(--hudby-accent-rgb),0.12)", color: "rgb(var(--hudby-accent-bright-rgb))" }}>
                    <Sparkles size={11} /> {t("affiliate.partnerProgram")}
                  </div>
                  <AnimatedPageTitle text={t("affiliate.title")} fontSize={30} className="hudby-text-bright mt-4 text-[30px] font-semibold leading-tight tracking-tight" />
                  <p className="hudby-muted mt-3 text-[14px] leading-relaxed">
                    {t("affiliate.description")}
                  </p>
                  <div className="affiliate-perk-grid mt-6 grid w-full grid-cols-3 gap-2.5">
                    <Perk icon={<TrendingUp size={15} />} label={t("affiliate.perk50")} />
                    <Perk icon={<Cookie size={15} />} label={t("affiliate.perk30Day")} />
                    <Perk icon={<InfinityIcon size={15} />} label={t("affiliate.perkLifetime")} />
                  </div>
                  <button onClick={handleJoin} disabled={busy} className="hudby-glass-btn mt-7 w-full px-6 py-3.5 text-[15px]">
                    <WhopLogo size={18} className="text-white" /> {busy ? t("affiliate.redirecting") : t("affiliate.continueWhop")}
                  </button>
                  <p className="hudby-muted mt-3 text-[11px]">{t("affiliate.signinHint")}</p>
                </div>
              </motion.div>
            )}

            {isPortal && (
              <motion.div key="portal" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-2xl">
                <div className="affiliate-portal-card hudby-surface hudby-border w-full space-y-3 rounded-3xl border p-5 shadow-2xl">
                  <div className="flex items-center gap-3 pb-1">
                    {portal.user?.picture ? (
                      <img src={portal.user.picture} alt="" className="h-10 w-10 shrink-0 rounded-full object-cover" />
                    ) : (
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white" style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>
                        {(portal.user?.username || portal.user?.name || "A")[0].toUpperCase()}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="hudby-text-bright truncate text-[15px] font-semibold">{t("affiliate.hello")}{portal.user?.name ? `, ${portal.user.name}` : ""} 👋</p>
                      <p className="hudby-muted truncate text-[11.5px]">{t("affiliate.welcomePortal")}</p>
                    </div>
                    <button onClick={handleLogout} className="hudby-glass-btn-ghost shrink-0 px-3 py-2 text-[12px]">
                      <LogOut size={13} /> {t("affiliate.signOut")}
                    </button>
                  </div>

                  <AffiliateReferralCard link={portal.referral_link} />

                  <AffiliateTraffic traffic={portal.traffic} signups={portal.signups} />

                  <div className="flex flex-col gap-3 rounded-xl border p-3 sm:flex-row sm:items-center" style={{ borderColor: "rgb(var(--hudby-accent-rgb) / 0.25)", background: "rgb(var(--hudby-accent-rgb) / 0.06)" }}>
                    <p className="hudby-text min-w-0 flex-1 text-[12px] leading-relaxed">
                      <span className="hudby-text-bright font-semibold">{t("affiliate.howManyConverted")}</span> {t("affiliate.seeConversions")}
                    </p>
                    <div className="grid shrink-0 grid-cols-2 gap-2">
                      <a href={portal.dashboard_url || "https://whop.com/affiliates/dashboard/"} target="_blank" rel="noopener noreferrer" className="hudby-glass-btn px-3 py-2 text-[12px]">
                        <BarChart3 size={13} /> {t("affiliate.dashboard")}
                      </a>
                      <a href={portal.payouts_url || "https://whop.com/home/"} target="_blank" rel="noopener noreferrer" className="hudby-glass-btn-ghost px-3 py-2 text-[12px]">
                        <Wallet size={13} /> {t("affiliate.collectPayouts")}
                      </a>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}

            {view === "error" && (
              <motion.div key="error" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="w-full max-w-md text-center">
                <div className="hudby-surface hudby-hairline mx-auto rounded-2xl border px-7 py-8 shadow-xl">
                  <p className="hudby-text-bright text-[16px] font-semibold">{t("affiliate.error")}</p>
                  <p className="hudby-muted mt-2 text-[13px]">{error}</p>
                  <button onClick={() => { clearTokens(); setView("landing"); }} className="hudby-glass-btn-ghost mt-5 px-5 py-2.5 text-[13px]">{t("affiliate.backToSignin")}</button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function Perk({ icon, label }) {
  return (
    <div className="affiliate-perk hudby-border hudby-surface-2 flex flex-col items-center gap-1.5 rounded-xl border px-2 py-3 text-center">
      <span style={{ color: "rgb(var(--hudby-accent-bright-rgb))" }}>{icon}</span>
      <span className="hudby-text text-[11px] font-medium leading-tight">{label}</span>
    </div>
  );
}