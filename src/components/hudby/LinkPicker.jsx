import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link as LinkIcon } from "lucide-react";
import LinkProjectsManager from "./LinkProjectsManager";

const C = {
  bg: "#16131c", border: "#2c2738", borderLit: "#3d3550",
  text: "#e0dce8", muted: "#7b7585", sparkle: "#a695c5", icon: "#8b839b",
};

// Composer popup for managing link projects. Highlights purple when any
// link is enabled, and surfaces enabled URLs up to the chat as reference context.
export default function LinkPicker({ onEnabledUrlsChange }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const ref = useRef(null);
  const active = count > 0;

  useEffect(() => {
    const h = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);

  return (
    <div className="relative" ref={ref}>
      <motion.button
        whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
        onClick={() => setOpen((o) => !o)}
        title="Links" aria-label="Links"
        className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors"
        style={{
          color: active ? C.sparkle : C.icon,
          background: active ? "rgba(139,92,246,0.18)" : "transparent",
        }}
      >
        <LinkIcon size={16} />
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 8, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
            className="absolute bottom-full left-0 z-40 mb-2 w-80 overflow-hidden rounded-xl border shadow-2xl"
            style={{ background: C.bg, borderColor: C.border }}
          >
            <div className="px-2.5 py-2">
              <p className="text-[10.5px] font-semibold uppercase tracking-wide" style={{ color: C.muted }}>
                Link projects
              </p>
              <p className="mt-0.5 text-[10.5px]" style={{ color: C.muted }}>
                Toggle links on to feed them as reference context to the AI.
              </p>
            </div>
            <LinkProjectsManager
              onEnabledUrlsChange={(urls) => {
                setCount(urls.length);
                onEnabledUrlsChange?.(urls);
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}