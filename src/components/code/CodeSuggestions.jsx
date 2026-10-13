// Code-page suggestion cards — styled to match the home chat's SuggestionCards:
// transparent fill, hairline border, left-aligned label with a bottom-left icon
// that lifts and tints purple on hover, plus a soft hover halo.

import { motion } from "framer-motion";
import { ShoppingBag, LayoutDashboard, BookOpen, Calendar } from "lucide-react";
import { useT } from "@/lib/i18n";

export default function CodeSuggestions({ onPick }) {
  const t = useT();
  const SUGGESTIONS = [
    { icon: ShoppingBag, label: t("code.suggest.ecommerce"), prompt: t("code.suggest.ecommercePrompt") },
    { icon: LayoutDashboard, label: t("code.suggest.analytics"), prompt: t("code.suggest.analyticsPrompt") },
    { icon: BookOpen, label: t("code.suggest.blog"), prompt: t("code.suggest.blogPrompt") },
    { icon: Calendar, label: t("code.suggest.booking"), prompt: t("code.suggest.bookingPrompt") },
  ];
  return (
    <div className="grid w-full grid-cols-2 gap-2.5">
      {SUGGESTIONS.map((s, i) => {
        const Icon = s.icon;
        return (
          <motion.button
            key={i}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 + i * 0.06, duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            whileHover={{ y: -3 }}
            onClick={() => onPick?.(s.prompt)}
            className="group relative overflow-hidden rounded-2xl border p-3 text-left transition-colors"
            style={{ background: "rgba(255,255,255,0.015)", borderColor: "rgba(255,255,255,0.06)" }}
          >
            <div
              className="pointer-events-none absolute -right-6 -top-6 h-16 w-16 rounded-full opacity-0 blur-2xl transition-all duration-500 group-hover:opacity-100"
              style={{ background: "rgba(139,92,246,0.18)" }}
            />
            <p className="relative text-[12px] leading-snug text-[#cfcfd4] transition-colors group-hover:text-white">
              {s.label}
            </p>
            <Icon
              size={16}
              className="relative mt-4 text-[#6b6b76] transition-all duration-300 group-hover:scale-110 group-hover:text-[#a78bfa]"
            />
            <span
              className="pointer-events-none absolute inset-0 rounded-2xl opacity-0 transition-opacity group-hover:opacity-100"
              style={{ boxShadow: "inset 0 0 0 1px rgba(139,92,246,0.22)" }}
            />
          </motion.button>
        );
      })}
    </div>
  );
}