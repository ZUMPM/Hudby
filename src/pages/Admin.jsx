import { useState, useEffect } from "react";
import { ShieldCheck } from "lucide-react";
import { base44 } from "@/api/base44Client";
import AffiliateAdmin from "@/components/hudby/AffiliateAdmin";
import AdminUsers from "@/components/admin/AdminUsers";
import AdminBots from "@/components/admin/AdminBots";
import AdminCredits from "@/components/admin/AdminCredits";
import AdminSettings from "@/components/admin/AdminSettings";
import "./Admin.css";

export default function Admin() {
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState("users");

  useEffect(() => {
    base44.auth.me().then(setUser).catch(() => {});
  }, []);

  if (user && user.role !== "admin") {
    return (
      <div className="flex h-full items-center justify-center px-6">
        <div className="max-w-sm text-center">
          <ShieldCheck size={32} className="hudby-muted mx-auto mb-3" />
          <h2 className="hudby-text-bright text-[16px] font-semibold">Admin access required</h2>
          <p className="hudby-muted mt-2 text-[13px]">Only workspace admins can manage this area.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="hudby-admin-page hudby-scroll h-full overflow-y-auto px-6 py-6 md:px-10">
      <div className="hudby-admin-container mx-auto max-w-3xl">
        {/* Tabs */}
        <div className="hudby-admin-tabs mb-6 flex items-center gap-1 rounded-xl border p-1 w-fit flex-wrap" style={{ borderColor: "rgba(var(--hudby-border-rgb),0.6)", background: "rgba(var(--hudby-surface-3-rgb),0.4)" }}>
          <TabBtn active={tab === "users"} onClick={() => setTab("users")}>Users</TabBtn>
          <TabBtn active={tab === "bots"} onClick={() => setTab("bots")}>Bots</TabBtn>
          <TabBtn active={tab === "credits"} onClick={() => setTab("credits")}>Credits</TabBtn>
          <TabBtn active={tab === "settings"} onClick={() => setTab("settings")}>Settings</TabBtn>
          <TabBtn active={tab === "affiliate"} onClick={() => setTab("affiliate")}>Affiliate</TabBtn>
        </div>

        {tab === "users" && <AdminUsers />}
        {tab === "bots" && <AdminBots />}
        {tab === "credits" && <AdminCredits />}
        {tab === "settings" && <AdminSettings />}
        {tab === "affiliate" && <AffiliateAdmin />}
      </div>
    </div>
  );
}

function TabBtn({ active, onClick, children }) {
  return (
    <button
      onClick={onClick}
      className={`relative rounded-lg px-4 py-2 text-[13px] font-medium transition-colors ${active ? "hudby-text-bright" : "hudby-muted hover:hudby-text"}`}
      style={active ? { background: "rgba(var(--hudby-accent-rgb),0.12)", boxShadow: "inset 0 0 0 1px rgba(var(--hudby-accent-rgb),0.25)" } : {}}
    >
      {children}
    </button>
  );
}