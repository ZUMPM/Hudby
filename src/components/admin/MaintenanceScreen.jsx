import { Wrench } from "lucide-react";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import { useAuth } from "@/lib/AuthContext";

export default function MaintenanceScreen() {
  const { maintenanceMessage, logout } = useAuth();
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[rgb(var(--hudby-bg-rgb))] p-4">
      <div className="max-w-md text-center">
        <div className="mb-5 flex items-center justify-center gap-2.5">
          <HudbyLogo size={32} />
          <span className="hudby-text-bright text-[18px] font-semibold tracking-tight">Hudby</span>
        </div>
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl mx-auto" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
          <Wrench size={28} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <h2 className="hudby-text-bright text-[22px] font-semibold">Under Maintenance</h2>
        <p className="hudby-muted mt-2 text-[14px] leading-relaxed">
          {maintenanceMessage || "We're performing scheduled maintenance to improve Hudby. Please check back shortly."}
        </p>
        <button onClick={() => logout(false)} className="hudby-glass-btn-ghost mt-6 px-5 py-2.5 text-[13px]">
          Log out
        </button>
      </div>
    </div>
  );
}