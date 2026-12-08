import { useEffect, useState } from "react";
import { CircleCheck, LoaderCircle } from "lucide-react";
import {
  Trace,
  TraceCollapsible,
  TraceCollapsibleContent,
  TraceCollapsibleTrigger,
  TraceIcon,
  TraceLine,
  TraceTitle,
  TraceDescription,
} from "@/components/ui/trace";
import "./ThoughtLine.css";

/**
 * shadcn AI Elements Reasoning composition.
 * This displays HUDBY request lifecycle activity only, never private model chain-of-thought.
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
  const title = isThinking ? label : (doneLabel || "Thought");
  const line = (
    <TraceLine status={isThinking ? "running" : undefined}>
      <TraceIcon>
        {isThinking ? <LoaderCircle size={13} className="animate-spin" /> : <CircleCheck size={13} />}
      </TraceIcon>
      <TraceTitle>{title}</TraceTitle>
      {!isThinking && <TraceDescription>{duration}</TraceDescription>}
    </TraceLine>
  );

  if (!items.length && !taskLabel) return <Trace className="hudby-reasoning">{line}</Trace>;

  return (
    <Trace className="hudby-reasoning">
      <TraceCollapsible open={open ?? isThinking} onOpenChange={setOpen}>
        <TraceCollapsibleTrigger>{line}</TraceCollapsibleTrigger>
        <TraceCollapsibleContent className="hudby-reasoning-content">
          {taskLabel && (
            <div className="hudby-reasoning-task">
              <span className="hudby-reasoning-task__label">Your request</span>
              <span>{taskLabel}</span>
            </div>
          )}
          {items.length > 0 && (
            <Trace className="gap-1">
              {items.map((step, index) => {
                const done = /^✓/.test(step.trim()) || (!isThinking && index < items.length);
                const clean = step.replace(/^✓\\s*/, "").trim();
                return (
                  <TraceLine key={`${index}-${clean}`}>
                    <TraceIcon>{done ? <CircleCheck size={11} /> : <span className="hudby-reasoning-step__dot" />}</TraceIcon>
                    <TraceTitle className="text-[10px]">{clean}</TraceTitle>
                  </TraceLine>
                );
              })}
            </Trace>
          )}
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  );
}
