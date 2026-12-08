import { useEffect, useState } from "react";
import { Check, ChevronDown, Sparkles } from "lucide-react";
import "./ThoughtLine.css";

/**
 * Compact user-facing activity trace inspired by ReactBits Thought Line.
 * Steps are supplied by real HUDBY request/activity state, never hidden model reasoning.
 */
export default function ThoughtLine({
  label = "Thinking…",
  doneLabel = "",
  steps = [],
  defaultOpen = false,
  isThinking = true,
  taskLabel = "",
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (!isThinking) return undefined;
    const startedAt = Date.now() - elapsed * 1000;
    const timer = window.setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [isThinking]);

  useEffect(() => {
    if (!isThinking) setOpen(false);
  }, [isThinking]);

  const items = Array.isArray(steps)
    ? steps.filter((step) => typeof step === "string" && step.trim()).slice(-8)
    : [];
  const duration = elapsed < 60 ? `${elapsed}s` : `${Math.floor(elapsed / 60)}m ${elapsed % 60}s`;

  return (
    <div className="hudby-thought-line" role="status" aria-live="polite">
      <div className="hudby-thought-line__top">
        <Sparkles className={`hudby-thought-line__glyph ${isThinking ? "is-thinking" : "is-complete"}`} size={13} aria-hidden="true" />
        <span className={`hudby-thought-line__label ${isThinking ? "is-thinking" : "is-complete"}`}>
          {isThinking ? label : (doneLabel || `Thought for ${duration}`)}
        </span>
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
          {taskLabel && (
            <div className="hudby-thought-line__task">
              <span className="hudby-thought-line__task-label">Your request</span>
              <span>{taskLabel}</span>
            </div>
          )}
          {items.map((step, index) => {
            const done = /^✓/.test(step.trim()) || (!isThinking && index < items.length);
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
