import { motion } from "framer-motion";
import { ListTodo, PenLine, Lightbulb } from "lucide-react";

const cards = [
  { icon: ListTodo, text: "Write a todo list for my day" },
  { icon: PenLine, text: "Draft a thoughtful reply to a friend" },
  { icon: Lightbulb, text: "Explain a tricky concept simply" },
];

export default function SuggestionCards({ onPick }) {
  return (
    <div className="grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-3">
      {cards.map((c, i) => (
        <motion.button
          key={i}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 + i * 0.08, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          whileHover={{ y: -4 }}
          onClick={() => onPick?.(c.text)}
          className="echo-surface echo-border group relative overflow-hidden rounded-2xl border p-4 text-left transition-colors hover:border-[rgba(var(--echo-accent-rgb),0.35)]"
        >
          <div className="absolute -right-8 -top-8 h-20 w-20 rounded-full blur-2xl transition-all duration-500" style={{ background: "rgba(var(--echo-accent-rgb),0)" }} />
          <div className="absolute -right-8 -top-8 h-20 w-20 rounded-full blur-2xl opacity-0 transition-all duration-500 group-hover:opacity-100" style={{ background: "rgba(var(--echo-accent-rgb),0.2)" }} />
          <p className="echo-muted relative text-[13px] leading-snug transition-colors group-hover:echo-text">
            {c.text}
          </p>
          <c.icon
            size={18}
            className="echo-muted relative mt-6 transition-all duration-300 group-hover:scale-110"
            style={{ color: undefined }}
          />
          <span className="pointer-events-none absolute inset-0 opacity-0 transition-opacity group-hover:opacity-100">
            <span className="absolute inset-0 rounded-2xl" style={{ boxShadow: "inset 0 0 0 1px rgba(var(--echo-accent-rgb),0.2)" }} />
          </span>
        </motion.button>
      ))}
    </div>
  );
}