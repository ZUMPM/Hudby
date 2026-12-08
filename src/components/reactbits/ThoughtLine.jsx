import { useEffect, useState } from "react";
import { Check, ChevronDown, LoaderCircle } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import "./ThoughtLine.css";

/**
 * HUDBY activity trace styled after shadcn AI Elements Reasoning.
 * Shows real app/request activity only; it never renders hidden model chain-of-thought.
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

  const line = (
    <span className="hudby-reasoning-line">
      {isThinking
        ? <LoaderCircle size={13} className="hudby-reasoning-line__icon is-running" aria-hidden="true" />
        : <Check size={13} className="hudby-reasoning-line__icon is-done" aria-hidden="true" />}
      <span className="hudby-reasoning-line__title">{isThinking ? label : (doneLabel || `Thought for ${duration}`)}</span>
      {items.length > 0 && <ChevronDown size={12} className={`hudby-reasoning-line__chevron ${open ? "is-open" : ""}`} aria-hidden="true" />}
    </span>
  );

  if (!items.length) return <div className="hudby-reasoning">{line}</div>;

  return (
    <div className="hudby-reasoning">
      <Collapsible open={open} onOpenChange={setOpen}>
        <CollapsibleTrigger className="hudby-reasoning-line" aria-label={open ? "Hide activity details" : "Show activity details"}>
          {line}
        </CollapsibleTrigger>
        <CollapsibleContent className="hudby-reasoning-content">
          {taskLabel && (
            <div className="hudby-reasoning-task">
              <span className="hudby-reasoning-task__label">Your request</span>
              <span>{taskLabel}</span>
            </div>
          )}
          {items.map((step, index) => {
            const done = /^✓/.test(step.trim()) || (!isThinking && index < items.length);
            const clean = step.replace(/^✓\s*/, "").trim();
            return (
              <div className={`hudby-reasoning-step ${done ? "is-done" : "is-current"}`} key={`${index}-${clean}`}>
                {done ? <Check size={11} aria-hidden="true" /> : <span className="hudby-reasoning-step__dot" aria-hidden="true" />}
                <span>{clean}</span>
              </div>
            );
          })}
        </CollapsibleContent>
      </Collapsible>
    </div>
  );
}
