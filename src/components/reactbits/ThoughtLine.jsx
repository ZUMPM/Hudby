import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import "./ThoughtLine.css";

/**
 * Compact activity trace inspired by ReactBits Thought Line.
 * Steps must come from real application events, never inferred model reasoning.
 */
export default function ThoughtLine({ label = "Thinking…", steps = [], defaultOpen = false, isThinking = true }) {
  const [open, setOpen] = useState(defaultOpen);
  const items = Array.isArray(steps)
    ? steps.filter((step) => typeof step === "string" && step.trim()).slice(-8)
    : [];
  return (
    <div className="hudby-thought-line" role="status" aria-live="polite">
      <div className="hudby-thought-line__top">
        <span className={`hudby-thought-line__label ${isThinking ? "is-thinking" : "is-complete"}`}>{label}</span>
        {items.length > 0 && (
          <button
            type="button"
            className="hudby-thought-line__toggle"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-label={open ? "Hide activity details" : "Show activity details"}
          >
            <span>{items.length} {items.length === 1 ? "step" : "steps"}</span>
            <ChevronDown size={12} className={open ? "is-open" : ""} />
          </button>
        )}
      </div>
      {open && items.length > 0 && (
        <div className="hudby-thought-line__trace">
          {items.map((step, index) => {
            const done = /^✓/.test(step.trim()) || index < items.length - 1;
            const clean = step.replace(/^✓\s*/, "").trim();
            return (
              <div className={`hudby-thought-line__step ${done ? "is-done" : "is-current"}`} key={`${index}-${clean}`}>
                <span className="hudby-thought-line__step-mark" aria-hidden="true">
                  {done ? <Check size={10} /> : <span />}
                </span>
                <span>{clean}</span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
