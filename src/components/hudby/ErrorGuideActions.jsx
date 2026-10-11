import { Link } from "react-router-dom";
import { ExternalLink, ArrowRight, RotateCcw } from "lucide-react";

const BTN = "flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-[12.5px] font-medium transition-opacity hover:opacity-90";
const PRIMARY = { background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))", color: "#fff" };
const SECONDARY = { background: "rgba(var(--hudby-accent-rgb),0.08)", border: "1px solid rgba(var(--hudby-accent-rgb),0.22)", color: "rgb(var(--hudby-accent-rgb))" };

// Buttons for an error guide: external pages open in a new tab, app pages navigate, retry re-runs the step.
export default function ErrorGuideActions({ links = [], onRetry, retryLabel = "Continue" }) {
  if (!links.length && !onRetry) return null;
  const hasPrimary = links.some((l) => l.primary);
  return (
    <div className="flex flex-wrap gap-2">
      {links.map((l) =>
        l.to ? (
          <Link key={l.label} to={l.to} className={BTN} style={l.primary ? PRIMARY : SECONDARY}>
            {l.label} <ArrowRight size={12} />
          </Link>
        ) : (
          <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className={BTN} style={l.primary ? PRIMARY : SECONDARY}>
            {l.label} <ExternalLink size={11} className="opacity-70" />
          </a>
        )
      )}
      {onRetry && (
        <button onClick={onRetry} className={BTN} style={hasPrimary ? SECONDARY : PRIMARY}>
          <RotateCcw size={12} /> {retryLabel}
        </button>
      )}
    </div>
  );
}