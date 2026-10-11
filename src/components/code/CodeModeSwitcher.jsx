import { motion } from "framer-motion";
import { Rocket, Code2 } from "lucide-react";

// Far-left top-bar switcher: Webapp Builder (deploy) vs Code (pure code, no deploy).
export default function CodeModeSwitcher({ mode, onChange }) {
  const modes = [
    { id: "builder", label: "Webapp Builder", icon: Rocket },
    { id: "code", label: "Code", icon: Code2 },
  ];

  return (
    <div className="flex items-center gap-0.5 rounded-lg p-0.5" style={{ background: "rgba(var(--hudby-surface-2-rgb),0.6)" }}>
      {modes.map((m) => {
        const Icon = m.icon;
        const active = mode === m.id;
        return (
          <button
            key={m.id}
            onClick={() => onChange(m.id)}
            className="relative flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[12px] font-medium transition-colors"
            style={{ color: active ? "rgb(var(--hudby-text-bright-rgb))" : "rgb(var(--hudby-muted-rgb))" }}
          >
            {active && (
              <motion.div
                layoutId="code-mode-pill"
                className="absolute inset-0 rounded-md"
                style={{ background: "rgba(var(--hudby-accent-rgb),0.12)", border: "1px solid rgba(var(--hudby-accent-rgb),0.25)" }}
                transition={{ type: "spring", stiffness: 400, damping: 32 }}
              />
            )}
            <Icon size={13} className="relative z-10" />
            <span className="relative z-10 hidden sm:inline">{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}