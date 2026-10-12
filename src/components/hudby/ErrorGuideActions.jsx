import { Link } from "react-router-dom";
import { ExternalLink, ArrowRight, RotateCcw } from "lucide-react";

// Buttons for an error guide: external pages open in a new tab, app pages navigate, retry re-runs the step.
export default function ErrorGuideActions({ links = [], onRetry, retryLabel = "Continue" }) {
  if (!links.length && !onRetry) return null;
  const hasPrimary = links.some((l) => l.primary);
  return (
    <div className="flex flex-wrap gap-2">
      {links.map((l) =>
        l.to ? (
          <Link key={l.label} to={l.to} className={`group ${l.primary ? "hudby-glass-btn" : "hudby-glass-btn-ghost"} px-3.5 py-2 text-[12.5px]`}>
            {l.label} <ArrowRight size={12} className="transition-transform group-hover:translate-x-0.5" />
          </Link>
        ) : (
          <a key={l.label} href={l.href} target="_blank" rel="noopener noreferrer" className={`group ${l.primary ? "hudby-glass-btn" : "hudby-glass-btn-ghost"} px-3.5 py-2 text-[12.5px]`}>
            {l.label} <ExternalLink size={11} className="opacity-70" />
          </a>
        )
      )}
      {onRetry && (
        <button onClick={onRetry} className={`group ${hasPrimary ? "hudby-glass-btn-ghost" : "hudby-glass-btn"} px-3.5 py-2 text-[12.5px]`}>
          <RotateCcw size={12} /> {retryLabel}
        </button>
      )}
    </div>
  );
}