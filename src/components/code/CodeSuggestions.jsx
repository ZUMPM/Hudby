import { motion } from "framer-motion";
import { ShoppingBag, LayoutDashboard, BookOpen, Calendar } from "lucide-react";

const SUGGESTIONS = [
  { icon: ShoppingBag, label: "E-commerce store", prompt: "Build a modern e-commerce store with product listings, a shopping cart, and Stripe checkout." },
  { icon: LayoutDashboard, label: "Analytics dashboard", prompt: "Create an analytics dashboard with charts, KPI cards, and a data table using Recharts." },
  { icon: BookOpen, label: "Blog platform", prompt: "Build a blog platform with article listings, individual post pages, and a clean reading experience." },
  { icon: Calendar, label: "Booking app", prompt: "Create a booking app with a calendar view, time slot selection, and a confirmation flow." },
];

export default function CodeSuggestions({ onPick }) {
  return (
    <div className="grid grid-cols-2 gap-2.5">
      {SUGGESTIONS.map((s, i) => {
        const Icon = s.icon;
        return (
          <motion.button
            key={i}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 + i * 0.06 }}
            onClick={() => onPick(s.prompt)}
            className="hudby-surface hudby-border group flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all hover:border-[rgba(var(--hudby-accent-rgb),0.3)]"
            style={{ background: "rgba(var(--hudby-surface-rgb),0.5)" }}
          >
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
              style={{ background: "rgba(var(--hudby-accent-rgb),0.08)" }}
            >
              <Icon size={15} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </div>
            <span className="hudby-text text-[12.5px] font-medium leading-tight">{s.label}</span>
          </motion.button>
        );
      })}
    </div>
  );
}