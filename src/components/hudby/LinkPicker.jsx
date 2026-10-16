import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link as LinkIcon } from "lucide-react";
import LinkProjectsManager from "./LinkProjectsManager";
import { useChatPalette } from "./chatPalette";

// Composer popup for managing link projects. Highlights purple when any
// link is enabled, and surfaces enabled URLs up to the chat as reference context.
export default function LinkPicker({ onEnabledUrlsChange }) {
  const [open, setOpen] = useState(false);
  const [count, setCount] = useState(0);
  const ref = useRef(null);
  const active = count > 0;
  const C = useChatPalette();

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
            {/* Header with gradient accent */}
            <div
              className="relative px-3 py-2.5"
              style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.08), transparent 70%)" }}
            >
              <div className="flex items-center gap-2">
                <div
                  className="flex h-7 w-7 items-center justify-center rounded-lg"
                  style={{ background: "rgba(139,92,246,0.12)" }}
                >
                  <LinkIcon size={14} style={{ color: C.sparkle }} />
                </div>
                <div className="min-w-0">
                  <p className="text-[12px] font-semibold hudby-text-bright">Link projects</p>
                  <p className="text-[10.5px] hudby-muted">Toggle links to feed as reference context</p>
                </div>
                {active && (
                  <span
                    className="ml-auto rounded-full px-2 py-0.5 text-[10px] font-semibold"
                    style={{ background: "rgba(139,92,246,0.14)", color: "rgb(var(--hudby-accent-bright-rgb))" }}
                  >
                    {count} active
                  </span>
                )}
              </div>
            </div>

            {/* Divider */}
            <div style={{ height: 1, background: "rgba(var(--hudby-border-rgb), 0.4)" }} />

            {/* Body */}
            <div className="px-2.5 pb-2.5 pt-2">
              <LinkProjectsManager
                onEnabledUrlsChange={(urls) => {
                  setCount(urls.length);
                  onEnabledUrlsChange?.(urls);
                }}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}