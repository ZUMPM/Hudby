import { Zap, Wrench, KeyRound, Server, AlertCircle, CircleHelp, ShieldCheck } from "lucide-react";
import { READINESS, readinessOf } from "@/lib/connectorStatus";

const ICONS = { ready: Zap, needs_app: Wrench, needs_user_key: KeyRound, needs_server_url: Server, unavailable: AlertCircle, unchecked: CircleHelp };

export default function AuthModeBadge({ audit }) {
  const key = readinessOf(audit);
  const { label, hint, tone } = READINESS[key];
  const Icon = ICONS[key];

  return (
    <>
      <span
        title={audit?.missing || hint}
        className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium"
        style={{ background: `rgba(var(${tone}),0.1)`, color: `rgb(var(${tone}))` }}
      >
        <Icon size={10} /> {label}
      </span>
      {audit?.verified_at && (
        <span
          title={`A real sign-in succeeded on ${new Date(audit.verified_at).toLocaleDateString()}`}
          className="flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium"
          style={{ background: "rgba(var(--hudby-success-rgb),0.1)", color: "rgb(var(--hudby-success-rgb))" }}
        >
          <ShieldCheck size={10} /> Verified
        </span>
      )}
    </>
  );
}