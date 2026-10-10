import { motion, AnimatePresence } from "framer-motion";
import { Plus, GitBranch, Globe, AlertCircle, Loader2, Check } from "lucide-react";

const STATUS_CONFIG = {
  idle: { label: "Draft", color: "var(--hudby-muted-rgb)", icon: null },
  planning: { label: "Planning", color: "var(--hudby-accent-rgb)", icon: Loader2 },
  repo_created: { label: "Repo created", color: "var(--hudby-accent-rgb)", icon: GitBranch },
  generating: { label: "Generating", color: "var(--hudby-accent-rgb)", icon: Loader2 },
  deploying: { label: "Deploying", color: "var(--hudby-accent-rgb)", icon: Loader2 },
  deployed: { label: "Live", color: "var(--hudby-success-rgb)", icon: Globe },
  error: { label: "Error", color: "var(--hudby-danger-rgb)", icon: AlertCircle },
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
          <p className="hudby-muted px-3 py-4 text-center text-[12px]">No projects yet</p>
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
                  className={`group mb-0.5 flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors ${
                    isActive ? "hudby-surface-2" : "hover:bg-[rgba(var(--hudby-accent-rgb),0.04)]"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className={`truncate text-[12.5px] font-medium ${isActive ? "hudby-text-bright" : "hudby-text"}`}>
                      {p.title}
                    </div>
                    <div className="hudby-muted truncate text-[10.5px]">
                      {p.framework || "—"}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {Icon && <Icon size={11} className={cfg.icon === Loader2 ? "animate-spin" : ""} style={{ color: `rgb(${cfg.color})` }} />}
                    <span className="text-[10px] font-medium" style={{ color: `rgb(${cfg.color})` }}>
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