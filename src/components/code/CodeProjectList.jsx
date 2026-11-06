import { motion, AnimatePresence } from "framer-motion";
import { Plus, GitBranch, Globe, AlertCircle, Loader2, Check, Rocket, Github } from "lucide-react";

const STATUS_CONFIG = {
  idle: { label: "Draft", color: "var(--hudby-muted-rgb)", icon: null, bg: "transparent" },
  planning: { label: "Planning", color: "var(--hudby-accent-rgb)", icon: Loader2, bg: "rgba(139,92,246,0.08)" },
  repo_created: { label: "Repo created", color: "var(--hudby-accent-rgb)", icon: GitBranch, bg: "rgba(139,92,246,0.08)" },
  generating: { label: "Generating", color: "var(--hudby-accent-rgb)", icon: Loader2, bg: "rgba(139,92,246,0.08)" },
  deploying: { label: "Deploying", color: "var(--hudby-accent-rgb)", icon: Loader2, bg: "rgba(139,92,246,0.08)" },
  deployed: { label: "Live", color: "var(--hudby-success-rgb)", icon: Globe, bg: "rgba(52,211,153,0.08)" },
  error: { label: "Error", color: "var(--hudby-danger-rgb)", icon: AlertCircle, bg: "rgba(248,113,113,0.08)" },
};

export default function CodeProjectList({ projects, activeId, onSelect, onNew, loading }) {
  return (
    <div className="flex flex-col">
      <div className="flex items-center justify-between px-4 py-2.5">
        <span className="hudby-muted text-[11px] font-semibold uppercase tracking-wider">Projects</span>
        <button
          onClick={onNew}
          className="flex items-center gap-1 rounded-md px-2 py-1 text-[12px] font-medium transition-colors hover:bg-[rgba(var(--hudby-accent-rgb),0.08)]"
          style={{ color: "rgb(var(--hudby-accent-rgb))" }}
        >
          <Plus size={13} /> New
        </button>
      </div>
      <div className="hudby-scroll max-h-[200px] flex-1 overflow-y-auto px-2 pb-2">
        {loading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 size={16} className="animate-spin hudby-muted" />
          </div>
        ) : projects.length === 0 ? (
          <div className="px-3 py-5 text-center">
            <Rocket size={20} className="hudby-muted mx-auto mb-2 opacity-40" />
            <p className="hudby-muted text-[12px]">No projects yet</p>
          </div>
        ) : (
          <AnimatePresence>
            {projects.map((p) => {
              const cfg = STATUS_CONFIG[p.status] || STATUS_CONFIG.idle;
              const Icon = cfg.icon;
              const isActive = p.id === activeId;
              return (
                <motion.button
                  key={p.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  onClick={() => onSelect(p)}
                  className={`group mb-0.5 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-all ${
                    isActive
                      ? "hudby-surface-2"
                      : "hover:bg-[rgba(var(--hudby-accent-rgb),0.04)]"
                  }`}
                  style={isActive ? { boxShadow: "inset 0 0 0 1px rgba(var(--hudby-accent-rgb),0.2)" } : undefined}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex min-w-0 items-center gap-1.5">
                      {p.repo_full_name && <Github size={11} className="shrink-0 hudby-muted" />}
                      <div className={`truncate text-[12.5px] font-medium ${isActive ? "hudby-text-bright" : "hudby-text"}`}>{p.title}</div>
                    </div>
                    <div className="hudby-muted truncate text-[10.5px]">
                      {p.framework || "—"}
                    </div>
                  </div>
                  <div
                    className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5"
                    style={{ background: cfg.bg }}
                  >
                    {Icon && <Icon size={10} className={cfg.icon === Loader2 ? "animate-spin" : ""} style={{ color: `rgb(${cfg.color})` }} />}
                    <span className="text-[9.5px] font-semibold" style={{ color: `rgb(${cfg.color})` }}>
                      {cfg.label}
                    </span>
                  </div>
                </motion.button>
              );
            })}
          </AnimatePresence>
        )}
      </div>
    </div>
  );
}