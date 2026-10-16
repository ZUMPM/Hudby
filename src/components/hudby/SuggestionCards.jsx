import { motion } from "framer-motion";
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
        <motion.button
          key={i}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 + i * 0.08, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
          whileHover={{ y: -3 }}
          onClick={() => onPick?.(c.text)}
          className="group relative overflow-hidden rounded-xl border p-3 text-left transition-colors"
          style={{
            background: "rgb(var(--hudby-surface-rgb))",
            borderColor: "rgba(var(--hudby-border-rgb), 0.22)",
          }}
        >
          {/* hover halo */}
          <div
            className="pointer-events-none absolute -right-6 -top-6 h-16 w-16 rounded-full opacity-0 blur-2xl transition-all duration-500 group-hover:opacity-100"
            style={{ background: "rgba(139,92,246,0.16)" }}
          />
          <div className="relative flex items-start gap-2.5">
            <div
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors"
              style={{ background: "rgba(139,92,246,0.08)" }}
            >
              <c.icon size={14} style={{ color: "rgb(var(--hudby-accent-bright-rgb))" }} />
            </div>
            <p className="text-[12px] leading-snug hudby-muted transition-colors group-hover:hudby-text-bright">
              {c.text}
            </p>
          </div>
          <span
            className="pointer-events-none absolute inset-0 rounded-xl opacity-0 transition-opacity group-hover:opacity-100"
            style={{ boxShadow: "inset 0 0 0 1px rgba(139,92,246,0.22)" }}
          />
        </motion.button>
      ))}
    </div>
  );
}