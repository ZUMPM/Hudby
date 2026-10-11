import { motion } from "framer-motion";
import { Play } from "lucide-react";

// Shown under a failed or paused build — resumes from the next unfinished step.
export default function CodeContinueButton({ onClick }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
      <button
        onClick={onClick}
        className="flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-white transition-opacity hover:opacity-90"
        style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
      >
        <Play size={12} fill="currentColor" />
        Continue building
      </button>
    </motion.div>
  );
}