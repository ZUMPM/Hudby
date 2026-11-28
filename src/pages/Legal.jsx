import { useState, useEffect } from "react";
import { useLocation, Link } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { FileText, Shield, Cookie, ArrowLeft, ExternalLink } from "lucide-react";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import TermsContent from "@/components/legal/TermsContent";
import PrivacyContent from "@/components/legal/PrivacyContent";
import CookiesContent from "@/components/legal/CookiesContent";
import "./Legal.css";

const TABS = [
  { id: "terms", label: "Terms of Service", icon: FileText },
  { id: "privacy", label: "Privacy Policy", icon: Shield },
  { id: "cookies", label: "Cookie Policy", icon: Cookie },
];

export default function Legal() {
  const location = useLocation();
  const [activeTab, setActiveTab] = useState("terms");

  useEffect(() => {
    const hash = location.hash.replace("#", "");
    if (TABS.some((t) => t.id === hash)) setActiveTab(hash);
  }, [location.hash]);

  return (
    <div className="hudby-legal-page hudby-bg min-h-screen">
      {/* Header */}
      <div className="hudby-legal-header hudby-border sticky top-0 z-10 border-b hudby-glass">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <HudbyLogo size={26} />
            <span className="hudby-text-bright text-[16px] font-semibold tracking-tight">Hudby</span>
          </div>
          <Link to="/" className="hudby-muted hover:hudby-text flex items-center gap-1.5 text-[13px] transition-colors">
            <ArrowLeft size={14} /> Back to app
          </Link>
        </div>
      </div>

      {/* Tab switcher */}
      <div className="hudby-legal-tabs mx-auto max-w-3xl px-6 pt-8">
        <div className="hudby-switcher mb-8 w-full">
          {TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  window.history.replaceState(null, "", `#${tab.id}`);
                }}
                className={`hudby-switcher-item relative flex flex-1 items-center justify-center gap-1.5 py-2 ${active ? "is-active" : ""}`}
              >
                {active && (
                  <motion.span layoutId="legal-tab-pill" className="hudby-switcher-pill" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
                )}
                <tab.icon size={14} className="relative" />
                <span className="relative hidden sm:inline">{tab.label}</span>
                <span className="relative sm:hidden">{tab.label.split(" ")[0]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Content */}
      <div className="hudby-legal-content mx-auto max-w-3xl px-6 pb-20">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.2 }}
          >
            {activeTab === "terms" && <TermsContent />}
            {activeTab === "privacy" && <PrivacyContent />}
            {activeTab === "cookies" && <CookiesContent />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}