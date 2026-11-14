import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Check, ChevronDown, Lock } from "lucide-react";
import { LANGUAGES } from "@/lib/languageStore";

// Compact language dropdown for API key creation. Matches the BotPicker style.
// `value` is the language display name (e.g. "Spanish") or "" for Auto.
export default function LanguagePicker({ value, onChange, compact = false, botCompact = false, locked = false }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const selected = LANGUAGES.find((l) => l.label === value) || LANGUAGES[0];

  useEffect(() => {
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, []);

  return (
    <div className="relative min-w-0" ref={ref}>
      {botCompact && <label className="hudby-muted mb-1 block text-[10.5px] font-medium">Language</label>}
      <button
        type="button"
        onClick={() => { if (!locked) setOpen((o) => !o); }}
        disabled={locked}
        className={`hudby-text flex w-full min-w-0 items-center border text-left transition-colors ${botCompact ? "hudby-surface-2 hudby-border rounded-lg justify-start gap-2 px-2.5 py-2 text-[12px] font-medium" : `api-soft-inset rounded-xl ${compact ? "justify-center gap-1.5 px-3 py-2 text-[12.5px] font-medium" : "gap-2.5 px-3 py-2.5 text-[13px]"}`}`}
      >
        <span className="text-[15px] leading-none shrink-0">{selected.flag}</span>
        <span className={`truncate ${botCompact ? "flex-1 text-left" : compact ? "flex-1 text-center" : "flex-1"} font-medium`}>{selected.label}</span>
        {locked ? <Lock size={13} className="hudby-muted shrink-0" /> : <ChevronDown size={compact ? 14 : 16} className={`hudby-muted shrink-0 transition-transform duration-200 ${open ? "rotate-180" : ""}`} />}
      </button>

      <AnimatePresence>
        {open && !locked && (
          <motion.div
            initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.15 }}
            className={`hudby-surface api-popover absolute z-50 mt-1.5 ${botCompact ? "right-0 w-max min-w-full max-w-[calc(100vw-32px)]" : "w-full"} overflow-hidden rounded-xl border shadow-xl`}
          >
            <div className="hudby-scroll max-h-[240px] overflow-y-auto">
              {LANGUAGES.map((l) => {
                const isSelected = (l.label === value) || (!value && l.code === "auto");
                return (
                  <button
                    key={l.code}
                    onClick={() => { onChange(l.code === "auto" ? "" : l.label); setOpen(false); }}
                    className="api-divider flex w-full items-center justify-between border-b px-3 py-2.5 text-left text-[13px] transition-colors last:border-0 hover:bg-[rgb(var(--hudby-accent-rgb)/0.04)]"
                    style={{ color: isSelected ? "rgb(var(--hudby-text-bright-rgb))" : "rgb(var(--hudby-text-rgb))", fontWeight: isSelected ? 600 : 400 }}
                  >
                    <span className="flex items-center gap-2">
                      <span className="text-[15px] leading-none">{l.flag}</span>
                      {l.label}
                    </span>
                    {isSelected && <Check size={14} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}