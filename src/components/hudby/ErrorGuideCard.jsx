import { useState } from "react";
import { motion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { getErrorGuide } from "@/lib/errorGuides";
import ErrorGuideActions from "./ErrorGuideActions";

// Guided error card used in every chat: what happened, the steps to fix it, and buttons to act.
export default function ErrorGuideCard({ code, message, onRetry, retryLabel }) {
  const guide = getErrorGuide(code, message);
  const [showDetails, setShowDetails] = useState(guide.key === "generic");
  const Icon = guide.icon;

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="hudby-border hudby-surface w-full overflow-hidden rounded-2xl border">
      <div className="flex items-start gap-3 px-4 py-3" style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.08), rgba(109,40,217,0.04))" }}>
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl" style={{ background: "rgba(var(--hudby-accent-rgb),0.12)" }}>
          <Icon size={17} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <div className="min-w-0">
          <p className="hudby-text-bright text-[13.5px] font-semibold">{guide.title}</p>
          <p className="hudby-muted mt-0.5 text-[12px] leading-relaxed">{guide.summary}</p>
        </div>
      </div>

      <div className="space-y-3.5 px-4 py-3.5">
        {guide.steps?.length > 0 && (
          <ol className="space-y-2">
            {guide.steps.map((s, i) => (
              <li key={i} className="flex gap-2.5">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10.5px] font-semibold" style={{ background: "rgba(var(--hudby-accent-rgb),0.12)", color: "rgb(var(--hudby-accent-rgb))" }}>
                  {i + 1}
                </span>
                <span className="hudby-text text-[12.5px] leading-relaxed">{s}</span>
              </li>
            ))}
          </ol>
        )}

        <ErrorGuideActions links={guide.links} onRetry={guide.retry ? onRetry : undefined} retryLabel={retryLabel} />

        {message && (
          <div>
            <button onClick={() => setShowDetails((v) => !v)} className="hudby-muted flex items-center gap-1 text-[11px] hover:opacity-80">
              <ChevronDown size={12} className={`transition-transform ${showDetails ? "rotate-180" : ""}`} /> Details
            </button>
            {showDetails && <p className="hudby-muted hudby-mono mt-1.5 break-words text-[11px] leading-relaxed">{message}</p>}
          </div>
        )}
      </div>
    </motion.div>
  );
}