import { useState } from "react";
import { Plug, ShieldQuestion, ShieldCheck, ShieldOff } from "lucide-react";

const MODES = [
  { id: "ask", label: "Ask", icon: ShieldQuestion, desc: "Confirm each action" },
  { id: "approve_all", label: "Approve all", icon: ShieldCheck, desc: "Auto-allow tools" },
  { id: "deny_all", label: "Deny all", icon: ShieldOff, desc: "Block all tools" },
];

export default function PermissionSwitcher({ mode, onChange }) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {MODES.map((m) => {
        const active = mode === m.id;
        const Icon = m.icon;
        return (
          <button
            key={m.id}
            onClick={() => onChange(m.id)}
            className="flex flex-col items-center gap-1 rounded-lg border px-2 py-2.5 text-center transition-all"
            style={active ? {
              borderColor: "rgb(var(--hudby-accent-rgb))",
              background: "rgb(var(--hudby-accent-rgb) / 0.08)",
            } : {
              borderColor: "rgb(var(--hudby-border-rgb))",
              background: "transparent",
            }}
          >
            <Icon size={16} style={active ? { color: "rgb(var(--hudby-accent-rgb))" } : { color: "rgb(var(--hudby-muted-rgb))" }} />
            <span className={`text-[11.5px] font-medium ${active ? "hudby-text-bright" : "hudby-muted"}`}>{m.label}</span>
            <span className="hudby-muted text-[10px] leading-tight">{m.desc}</span>
          </button>
        );
      })}
    </div>
  );
}