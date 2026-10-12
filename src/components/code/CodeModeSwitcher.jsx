import { motion } from "framer-motion";
import { Rocket, Code2 } from "lucide-react";

// Far-left top-bar switcher: Webapp Builder (deploy) vs Code (pure code, no deploy).
export default function CodeModeSwitcher({ mode, onChange }) {
  const modes = [
    { id: "builder", label: "Webapp Builder", icon: Rocket },
    { id: "code", label: "Code", icon: Code2 },
  ];

  return (
    <div className="hudby-switcher">
      {modes.map((m) => {
        const Icon = m.icon;
        const active = mode === m.id;
        return (
          <button
            key={m.id}
            onClick={() => onChange(m.id)}
            className={`hudby-switcher-item flex items-center gap-1.5 px-2.5 py-1 text-[12px] ${active ? "is-active" : ""}`}
          >
            {active && (
              <motion.div layoutId="code-mode-pill" className="hudby-switcher-pill" transition={{ type: "spring", stiffness: 400, damping: 32 }} />
            )}
            <Icon size={13} className="relative z-10" />
            <span className="relative z-10 hidden sm:inline">{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}