import { useState } from "react";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Trace, TraceCollapsible, TraceCollapsibleContent, TraceCollapsibleTrigger, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import {
  ArrowRight, ArrowLeft, ArrowUpRight, Globe, Check, CheckCircle2, Circle, ListChecks,
  ListTodo, AlertCircle, ChevronDown, ClipboardList, MessageSquareText,
} from "lucide-react";

const text = (value, fallback = "") => typeof value === "string" ? value : fallback;
const array = (value) => Array.isArray(value) ? value : [];
const safeUrl = (value) => {
  try {
    const url = new URL(String(value || ""));
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : "";
  } catch { return ""; }
};
const statusLabel = (status) => ({
  completed: "Completed", running: "In progress", pending: "Up next", error: "Needs attention",
}[status] || "Planned");

function StatusIcon({ status = "pending" }) {
  if (status === "completed") return <CheckCircle2 size={15} style={{ color: "rgb(var(--hudby-success-rgb))" }} />;
  if (status === "running") return <span className="flex h-[15px] w-[15px] items-center justify-center"><span className="h-2 w-2 animate-pulse rounded-full" style={{ background: "rgb(var(--hudby-accent-bright-rgb))" }} /></span>;
  if (status === "error") return <AlertCircle size={15} style={{ color: "rgb(var(--hudby-danger-rgb))" }} />;
  return <Circle size={15} className="hudby-muted" />;
}

function PlanBlock({ payload }) {
  const steps = array(payload.steps);
  const completed = steps.filter((step) => step?.status === "completed").length;
  const running = steps.some((step) => step?.status === "running");
  const [open, setOpen] = useState(true);
  return (
    <Card className="hudby-structured-card my-3 overflow-hidden rounded-xl border hudby-border hudby-surface shadow-none">
      <button type="button" onClick={() => setOpen((value) => !value)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgb(var(--hudby-accent-rgb) / .12)", color: "rgb(var(--hudby-accent-bright-rgb))" }}><ListChecks size={16} /></span>
        <span className="min-w-0 flex-1">
          <span className="hudby-text-bright block text-[12px] font-semibold">{text(payload.title, "Plan")}</span>
          <span className="hudby-muted mt-0.5 block text-[10px]">{completed} of {steps.length} steps completed{running ? " · In progress" : ""}</span>
        </span>
        <ChevronDown size={15} className={"hudby-muted transition-transform " + (open ? "rotate-180" : "")} />
      </button>
      {text(payload.description) && <p className="hudby-muted px-3.5 pb-2 text-[11px] leading-relaxed">{payload.description}</p>}
      {steps.length > 0 && <div className="px-3.5 pb-3.5">
        <div className="mb-3 h-1 overflow-hidden rounded-full" style={{ background: "rgb(var(--hudby-border-rgb))" }}>
          <div className="h-full rounded-full transition-all" style={{ width: (completed / steps.length * 100) + "%", background: "rgb(var(--hudby-accent-bright-rgb))" }} />
        </div>
        {open && <div className="space-y-3">
          {steps.map((step, index) => (
            <div key={step.id || index} className="flex items-start gap-2.5">
              <span className="mt-0.5 shrink-0"><StatusIcon status={step.status} /></span>
              <span className="min-w-0 flex-1">
                <span className={"block text-[11.5px] font-medium " + (step.status === "completed" ? "hudby-muted" : "hudby-text")}>{text(step.title, "Step " + (index + 1))}</span>
                {text(step.description) && <span className="hudby-muted mt-0.5 block text-[10.5px] leading-relaxed">{step.description}</span>}
              </span>
              <Badge variant={step.status === "error" ? "destructive" : step.status === "completed" ? "secondary" : "outline"} className="shrink-0 px-1.5 py-0 text-[9px] font-medium">{statusLabel(step.status)}</Badge>
            </div>
          ))}
        </div>}
      </div>}
    </Card>
  );
}

function TaskBlock({ payload }) {
  const status = payload.status || "pending";
  const steps = array(payload.steps);
  const [open, setOpen] = useState(status === "running" || status === "error");
  return (
    <Card className="hudby-structured-card my-3 overflow-hidden rounded-xl border hudby-border hudby-surface shadow-none">
      <button type="button" onClick={() => setOpen((value) => !value)} className="flex w-full items-center gap-3 px-3.5 py-3 text-left">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgb(var(--hudby-accent-rgb) / .12)", color: "rgb(var(--hudby-accent-bright-rgb))" }}><ClipboardList size={16} /></span>
        <span className="min-w-0 flex-1">
          <span className="hudby-text block text-[11.5px] font-semibold">{text(payload.title, "Task update")}</span>
          <span className="mt-0.5 block"><Badge variant={status === "error" ? "destructive" : status === "completed" ? "secondary" : "outline"} className="px-1.5 py-0 text-[9px] font-medium">{statusLabel(status)}</Badge></span>
        </span>
        <StatusIcon status={status} />
        {steps.length > 0 && <ChevronDown size={14} className={"hudby-muted transition-transform " + (open ? "rotate-180" : "")} />}
      </button>
      {text(payload.description) && <p className="hudby-muted px-3.5 pb-3 text-[11px] leading-relaxed">{payload.description}</p>}
      {open && steps.length > 0 && <div className="space-y-2 border-t px-3.5 py-3 hudby-border">
        {steps.map((step, index) => <div key={step.id || index} className="flex items-center gap-2.5 text-[11px]">
          <StatusIcon status={step.status} /><span className="hudby-text">{text(step.title, "Step " + (index + 1))}</span>
        </div>)}
      </div>}
    </Card>
  );
}

function QueueBlock({ payload }) {
  const todo = array(payload.todo);
  const completed = array(payload.completed);
  const [showDone, setShowDone] = useState(false);
  return (
    <Card className="hudby-structured-card my-3 rounded-xl border p-3 hudby-border hudby-surface shadow-none">
      <div className="mb-3 flex items-center gap-2.5">
        <ListTodo size={15} className="hudby-muted" />
        <span className="hudby-text text-[11.5px] font-semibold">{text(payload.title, "Next steps")}</span>
        <span className="hudby-muted ml-auto text-[10px]">{todo.length} remaining</span>
      </div>
      {todo.length > 0 ? <div className="space-y-2">
        {todo.map((item, index) => <div key={index} className="flex items-start gap-2.5"><Circle size={13} className="hudby-muted mt-0.5 shrink-0" /><span className="hudby-text text-[11px] leading-relaxed">{text(item, String(item))}</span></div>)}
      </div> : <p className="hudby-muted text-[11px]">Nothing left in the queue.</p>}
      {completed.length > 0 && <div className="mt-3 border-t pt-2.5 hudby-border">
        <button type="button" onClick={() => setShowDone((value) => !value)} className="hudby-muted flex items-center gap-2 text-[10px]"><Check size={12} /> {completed.length} completed <ChevronDown size={12} className={showDone ? "rotate-180" : ""} /></button>
        {showDone && <div className="mt-2 space-y-2">{completed.map((item,index) => <div key={index} className="flex items-start gap-2.5"><CheckCircle2 size={13} style={{ color: "rgb(var(--hudby-success-rgb))" }} /><span className="hudby-muted text-[11px] line-through">{text(item, String(item))}</span></div>)}</div>}
      </div>}
    </Card>
  );
}

function QuestionnaireBlock({ payload, onAction }) {
  const questions = array(payload.questions).slice(0, 4);
  const [answers, setAnswers] = useState({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [validationError, setValidationError] = useState("");
  if (!questions.length) return null;

  const question = questions[activeIndex];
  const questionId = question.id || String(activeIndex);
  const value = answers[questionId] ?? (question.type === "multiple" ? [] : "");
  const options = array(question.options);
  const isAnswered = (answer) => answer != null && answer !== "" && (!Array.isArray(answer) || answer.length > 0);
  const setAnswer = (nextValue) => {
    setAnswers((current) => ({ ...current, [questionId]: nextValue }));
    setValidationError("");
  };
  const answerText = (answerState = answers) => questions.map((item, index) => {
    const answer = answerState[item.id || String(index)];
    if (!isAnswered(answer)) return null;
    return text(item.label, "Question " + (index + 1)) + ": " + (Array.isArray(answer) ? answer.join(", ") : answer);
  }).filter(Boolean);
  const submit = (event, answerState = answers) => {
    event?.preventDefault?.();
    const missing = questions.find((item, index) => item.required && !isAnswered(answerState[item.id || String(index)]));
    if (missing) {
      setActiveIndex(questions.indexOf(missing));
      setValidationError("Please answer this required question before continuing.");
      return;
    }
    const response = answerText(answerState);
    onAction?.(response.length ? "Here are my answers:\n" + response.map((item) => "- " + item).join("\n") : "I would like to continue without answering these questions.", { submit: true });
  };
  const validateCurrent = () => {
    if (question.required && !isAnswered(value)) {
      setValidationError("Please answer this required question before continuing.");
      return false;
    }
    setValidationError("");
    return true;
  };
  const next = () => {
    if (!validateCurrent()) return;
    if (activeIndex < questions.length - 1) setActiveIndex((index) => index + 1);
    else submit();
  };
  const skip = () => {
    if (question.required) return;
    const nextAnswers = { ...answers, [questionId]: "" };
    setAnswers(nextAnswers);
    setValidationError("");
    if (activeIndex < questions.length - 1) setActiveIndex((index) => index + 1);
    else submit(null, nextAnswers);
  };
  const progress = Math.round(((activeIndex + 1) / questions.length) * 100);
  const multiple = question.type === "multiple";

  return (
    <form onSubmit={(event) => { event.preventDefault(); next(); }} className="hudby-structured-card my-3 rounded-xl border p-3.5 hudby-border hudby-surface">
      <div className="mb-4 flex items-start gap-2.5">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgb(var(--hudby-accent-rgb) / .12)", color: "rgb(var(--hudby-accent-bright-rgb))" }}><MessageSquareText size={16} /></span>
        <span className="min-w-0 flex-1">
          <span className="hudby-text block text-[12px] font-semibold">{text(payload.title, "A few quick questions")}</span>
          {text(payload.description) && <span className="hudby-muted mt-0.5 block text-[10.5px]">{payload.description}</span>}
        </span>
        <span className="hudby-muted shrink-0 text-[10px] tabular-nums">Question {activeIndex + 1} of {questions.length}</span>
      </div>
      <div className="mb-4 h-1 overflow-hidden rounded-full hudby-surface-2" role="progressbar" aria-label="Questionnaire progress" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <div className="h-full rounded-full transition-[width] duration-200" style={{ width: progress + "%", background: "rgb(var(--hudby-accent-bright-rgb))" }} />
      </div>
      <fieldset key={questionId} className="min-w-0">
        <legend className="hudby-text mb-2.5 text-[12px] font-medium">{text(question.label, "Question " + (activeIndex + 1))}{question.required && <span className="ml-1 text-rose-400">*</span>}</legend>
        {question.type === "text" || !options.length ? (
          <Input autoFocus value={typeof value === "string" ? value : ""} onChange={(event) => setAnswer(event.target.value)} placeholder={text(question.placeholder, "Type your answer…")} className="hudby-input h-10 text-[12px]" />
        ) : multiple ? (
          <div className="grid gap-2 sm:grid-cols-2">
            {options.map((option, optionIndex) => {
              const optionValue = text(option.value, text(option.label, String(optionIndex)));
              const selected = Array.isArray(value) && value.includes(optionValue);
              return <button key={optionValue} type="button" aria-pressed={selected} onClick={() => setAnswer(selected ? value.filter((item) => item !== optionValue) : [...value, optionValue])} className="flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-[11px] transition-colors" style={{ borderColor: selected ? "rgb(var(--hudby-accent-rgb) / .65)" : "rgb(var(--hudby-border-rgb))", background: selected ? "rgb(var(--hudby-accent-rgb) / .10)" : "transparent" }}>
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded border" style={{ borderColor: selected ? "rgb(var(--hudby-accent-bright-rgb))" : "rgb(var(--hudby-border-rgb))", background: selected ? "rgb(var(--hudby-accent-rgb) / .25)" : "transparent" }}>{selected && <Check size={11} />}</span>
                <span>{text(option.label, optionValue)}</span>
              </button>;
            })}
          </div>
        ) : (
          <RadioGroup value={typeof value === "string" ? value : ""} onValueChange={setAnswer} className="grid gap-2 sm:grid-cols-2">
            {options.map((option, optionIndex) => {
              const optionValue = text(option.value, text(option.label, String(optionIndex)));
              return <label key={optionValue} className="flex cursor-pointer items-center gap-2.5 rounded-lg border px-3 py-2.5 text-[11px] transition-colors" style={{ borderColor: value === optionValue ? "rgb(var(--hudby-accent-rgb) / .65)" : "rgb(var(--hudby-border-rgb))", background: value === optionValue ? "rgb(var(--hudby-accent-rgb) / .10)" : "transparent" }}>
                <RadioGroupItem value={optionValue} />
                <span className="hudby-text">{text(option.label, optionValue)}</span>
              </label>;
            })}
          </RadioGroup>
        )}
      </fieldset>
      {validationError && <p role="alert" className="mt-3 text-[10.5px] text-rose-400">{validationError}</p>}
      <div className="mt-4 flex items-center justify-between gap-2">
        <button type="button" disabled={activeIndex === 0} onClick={() => { setActiveIndex((index) => Math.max(0, index - 1)); setValidationError(""); }} className="inline-flex items-center gap-1 rounded-lg px-2.5 py-2 text-[11px] hudby-muted hover:hudby-text disabled:cursor-default disabled:opacity-35"><ArrowLeft size={12} /> Previous</button>
        <div className="flex items-center gap-2">
          {!question.required && <button type="button" onClick={skip} className="rounded-lg px-2.5 py-2 text-[11px] hudby-muted hover:hudby-text">Skip</button>}
          <button type="submit" className="hudby-question-submit inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-[11px] font-medium hudby-border">{activeIndex === questions.length - 1 ? "Send answers" : "Next"} <ArrowRight size={13} /></button>
        </div>
      </div>
    </form>
  );
}
function SuggestionBlock({ payload, onAction }) {
  const suggestions = array(payload.suggestions).map((item) =>
    typeof item === "string" ? { label: item, prompt: item } : {
      label: text(item?.label, text(item?.title, "")),
      prompt: text(item?.prompt, text(item?.text, text(item?.label, ""))),
    }
  ).filter((item) => item.label && item.prompt).slice(0, 6);
  if (!suggestions.length) return null;
  return (
    <div className="my-3 flex flex-wrap gap-2" aria-label="Suggested follow-up prompts">
      {suggestions.map((suggestion, index) => (
        <button key={index} type="button" onClick={() => onAction?.(suggestion.prompt)} className="inline-flex max-w-full items-center gap-2 rounded-full border px-3 py-2 text-left text-[11px] transition-colors hudby-border hudby-surface-2 hover:hudby-text">
          <span className="truncate">{suggestion.label}</span><ArrowRight size={11} className="shrink-0 hudby-muted" />
        </button>
      ))}
    </div>
  );
}

function ConfirmationBlock({ payload, onAction }) {
  const [choice, setChoice] = useState("");
  const choose = (next) => {
    setChoice(next);
    const message = next === "confirm" ? text(payload.confirmMessage, "I'd like to continue with: " + text(payload.title, "the proposed option") + ".") :
      text(payload.cancelMessage, "I'd prefer not to continue with that for now.");
    onAction?.(message);
  };
  return (
    <Card className="hudby-structured-card my-3 rounded-xl border p-3 hudby-border hudby-surface shadow-none">
      <div className="flex items-start gap-3">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg" style={{ background: "rgb(var(--hudby-accent-rgb) / .12)", color: "rgb(var(--hudby-accent-bright-rgb))" }}><MessageSquareText size={16} /></span>
        <div className="min-w-0 flex-1">
          <div className="hudby-text text-[12px] font-semibold">{text(payload.title, "Choose how to continue")}</div>
          {text(payload.description) && <p className="hudby-muted mt-1 text-[11px] leading-relaxed">{payload.description}</p>}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={Boolean(choice)} onClick={() => choose("confirm")} className="hudby-glass-btn inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-[11px] disabled:opacity-50">{text(payload.confirmLabel, "Continue")} <ArrowRight size={12} /></button>
        <button type="button" disabled={Boolean(choice)} onClick={() => choose("cancel")} className="hudby-muted rounded-lg border px-3 py-2 text-[11px] hudby-border hover:hudby-text disabled:opacity-50">{text(payload.cancelLabel, "Not now")}</button>
      </div>
      {choice && <p className="hudby-muted mt-2 text-[9.5px]">Added to the chat composer. Review and send when ready.</p>}
    </Card>
  );
}

function SourcesBlock({ payload, onOpenLink }) {
  const sources = [...new Map(
    array(payload.sources)
      .map((source) => ({ ...source, href: safeUrl(source.url) }))
      .filter((source) => source.href)
      .map((source) => [source.href, source])
  ).values()];
  if (!sources.length) return null;

  return (
    <Trace className="my-3 text-[12px]">
      <TraceCollapsible defaultOpen={false}>
        <TraceCollapsibleTrigger>
          <TraceLine>
            <TraceIcon><Globe size={13} /></TraceIcon>
            <TraceTitle>Used {sources.length} {sources.length === 1 ? "source" : "sources"}</TraceTitle>
          </TraceLine>
        </TraceCollapsibleTrigger>
        <TraceCollapsibleContent className="pt-2">
          <Trace className="gap-1 pl-5">
            {sources.map((source) => {
              let host = "";
              try { host = new URL(source.href).hostname.replace(/^www\\./, ""); } catch {}
              return (
                <a
                  key={source.href}
                  href={source.href}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(event) => {
                    if (onOpenLink) {
                      event.preventDefault();
                      onOpenLink(source.href, text(source.title, host));
                    }
                  }}
                  className="block min-w-0 rounded-md py-1 transition-colors hover:text-foreground"
                >
                  <TraceLine className="w-full gap-2">
                    <TraceIcon><Globe size={12} /></TraceIcon>
                    <TraceTitle className="text-[11px]">
                      {text(source.title, host)}
                      <span className="sr-only"> (opens in a new tab)</span>
                    </TraceTitle>
                    <TraceIcon className="ml-auto"><ArrowUpRight size={12} /></TraceIcon>
                  </TraceLine>
                </a>
              );
            })}
          </Trace>
        </TraceCollapsibleContent>
      </TraceCollapsible>
    </Trace>
  );
}

export default function StructuredResponseBlock({ type, payload = {}, onAction, onOpenLink }) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return null;
  if (type === "plan") return <PlanBlock payload={payload} />;
  if (type === "task") return <TaskBlock payload={payload} />;
  if (type === "queue") return <QueueBlock payload={payload} />;
  if (type === "questionnaire") return <QuestionnaireBlock payload={payload} onAction={onAction} />;
  if (type === "suggestion") return <SuggestionBlock payload={payload} onAction={onAction} />;
  if (type === "confirmation") return <ConfirmationBlock payload={payload} onAction={onAction} />;
  if (type === "sources") return <SourcesBlock payload={payload} onOpenLink={onOpenLink} />;
  return null;
}
