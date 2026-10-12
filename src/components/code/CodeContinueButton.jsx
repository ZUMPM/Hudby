import { motion } from "framer-motion";
import { Play } from "lucide-react";

// Shown under a failed or paused build — resumes from the next unfinished step.
export default function CodeContinueButton({ onClick }) {
  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
      <button onClick={onClick} className="hudby-glass-btn group px-3 py-1.5 text-[12.5px]">
        <Play size={12} fill="currentColor" />
        Continue building
      </button>
    </motion.div>
  );
}