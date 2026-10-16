import { ListTodo, PenLine, Lightbulb } from "lucide-react";
import { useT } from "@/lib/i18n";

export default function SuggestionCards({ onPick }) {
  const t = useT();
  const CARDS = [
    { icon: ListTodo, text: t("suggest.todo") },
    { icon: PenLine, text: t("suggest.reply") },
    { icon: Lightbulb, text: t("suggest.explain") },
  ];
  return (
    <div className="grid w-full max-w-xl grid-cols-1 gap-2 sm:grid-cols-3">
      {CARDS.map((c, i) => (
        <button
          key={i}
          onClick={() => onPick?.(c.text)}
          className="group relative overflow-hidden rounded-xl border border-[rgb(var(--hudby-surface-3-rgb))] bg-[rgb(var(--hudby-surface-rgb))] p-3 text-left transition-colors duration-300 hover:border-[rgb(var(--hudby-border-rgb))] hover:bg-[rgb(var(--hudby-surface-2-rgb))]"
        >
          <div className="relative flex items-start gap-2.5">
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg"
              style={{ background: "rgba(139,92,246,0.08)" }}
            >
              <c.icon size={14} style={{ color: "rgb(var(--hudby-accent-bright-rgb))" }} />
            </div>
            <p className="text-[12px] leading-snug hudby-muted transition-colors group-hover:hudby-text-bright">
              {c.text}
            </p>
          </div>
        </button>
      ))}
    </div>
  );
}