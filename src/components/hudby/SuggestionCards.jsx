// HUDby welcome suggestion grid — matches the reference design:
// three rounded-rect cards, transparent fill, hairline border, small
// top-left descriptive text and a bottom-left icon that lifts on hover.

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
    <div className="grid w-full max-w-2xl grid-cols-1 gap-3 sm:grid-cols-3">
      {CARDS.map((c, i) => (
        <motion.button
          key={i}
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 + i * 0.08, duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          whileHover={{ y: -4 }}
          onClick={() => onPick?.(c.text)}
          className="group relative overflow-hidden rounded-2xl border p-4 text-left transition-colors"
          style={{
            background: "rgba(255,255,255,0.015)",
            borderColor: "rgba(255,255,255,0.06)",
          }}
        >
          {/* hover halo */}
          <div
            className="pointer-events-none absolute -right-8 -top-8 h-20 w-20 rounded-full opacity-0 blur-2xl transition-all duration-500 group-hover:opacity-100"
            style={{ background: "rgba(139,92,246,0.18)" }}
          />
          <p className="relative text-[13px] leading-snug text-[#cfcfd4] transition-colors group-hover:text-white">
            {c.text}
          </p>
          <c.icon
            size={18}
            className="relative mt-6 text-[#6b6b76] transition-all duration-300 group-hover:scale-110 group-hover:text-[#a78bfa]"
          />
          <span
            className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity group-hover:opacity-100"
            style={{ boxShadow: "inset 0 0 0 1px rgba(139,92,246,0.22)" }}
          />
        </motion.button>
      ))}
    </div>
  );
}