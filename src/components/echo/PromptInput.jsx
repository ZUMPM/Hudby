import { useRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUp,
  Paperclip,
  Mic,
  Image as ImageIcon,
  Music2,
  MessageSquare,
  Sparkles,
  Square,
  Check,
  ChevronDown,
} from "lucide-react";

const MODELS = [
  { id: "3.5-sonnet", name: "3.5 Sonnet", desc: "Balanced speed & intelligence" },
  { id: "opus", name: "Opus", desc: "Most capable, deeper reasoning" },
  { id: "haiku", name: "Haiku", desc: "Fastest for quick tasks" },
];

export default function PromptInput({ value, onChange, onSubmit, onStop, busy, placeholder }) {
  const ref = useRef(null);
  const [focused, setFocused] = useState(false);
  const [model, setModel] = useState(MODELS[0]);
  const [modelOpen, setModelOpen] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 200) + "px";
  }, [value]);

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (value.trim() && !busy) onSubmit();
    }
  };

  const canSend = value.trim().length > 0;

  return (
    <div className="relative mx-auto w-full max-w-3xl">
      {/* Animated glow border — intensifies on focus, typing, and generating */}
      <motion.div
        className="pointer-events-none absolute -inset-[1.5px] rounded-[26px]"
        style={{
          background:
            "conic-gradient(from 0deg, transparent 0deg, rgba(var(--echo-accent-rgb),0.7) 90deg, rgba(var(--echo-accent-rgb),0.3) 150deg, transparent 220deg, rgba(var(--echo-accent-deep-rgb),0.5) 340deg, transparent 360deg)",
          filter: `blur(${focused || busy ? 7 : 5}px)`,
        }}
        animate={{ rotate: 360, opacity: focused || busy ? 1 : 0.7 }}
        transition={{ duration: busy ? 4 : focused ? 7 : 11, ease: "linear", repeat: Infinity }}
      />
      <motion.div
        className="pointer-events-none absolute -inset-[1px] rounded-[25px]"
        style={{ boxShadow: `inset 0 0 0 1px rgba(var(--echo-accent-rgb),${focused ? 0.4 : 0.2})` }}
        animate={{
          boxShadow: focused || busy
            ? [`0 0 0 0 rgba(var(--echo-accent-rgb),0)`, `0 0 32px 0 rgba(var(--echo-accent-rgb),0.28)`, `0 0 0 0 rgba(var(--echo-accent-rgb),0)`]
            : `0 0 0 0 rgba(var(--echo-accent-rgb),0)`,
        }}
        transition={{ duration: 3.4, ease: "easeInOut", repeat: Infinity }}
      />

      <div className="echo-glass relative rounded-[24px] border echo-border">
        <textarea
          ref={ref}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKey}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder || "Ask AI anything or write your request..."}
          className="echo-text echo-scroll block w-full resize-none bg-transparent px-5 pt-4 pb-2 text-[15px] leading-relaxed placeholder:text-[rgba(var(--echo-muted-rgb),0.7)] focus:outline-none"
        />

        {/* toolbar */}
        <div className="flex items-center gap-1 px-3 pb-3 pt-1">
          <ToolBtn icon={MessageSquare} active label="Chat mode" />
          <ToolBtn icon={ImageIcon} label="Image" />
          <ToolBtn icon={Music2} label="Audio" />

          {/* Model selector */}
          <div className="relative ml-1">
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => setModelOpen((o) => !o)}
              className="echo-muted flex items-center gap-1.5 rounded-full border echo-border echo-surface px-3 py-1.5 text-[12.5px] font-medium transition-colors hover:echo-text"
            >
              <Sparkles size={13} style={{ color: "rgb(var(--echo-accent-rgb))" }} />
              {model.name}
              <motion.span animate={{ rotate: modelOpen ? 180 : 0 }}>
                <ChevronDown size={13} />
              </motion.span>
            </motion.button>
            <AnimatePresence>
              {modelOpen && (
                <>
                  <div className="fixed inset-0 z-30" onClick={() => setModelOpen(false)} />
                  <motion.div
                    initial={{ opacity: 0, y: 8, scale: 0.96 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 8, scale: 0.96 }}
                    transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
                    className="echo-glass echo-border absolute bottom-full left-0 z-40 mb-2 w-64 rounded-2xl border p-1.5 shadow-2xl"
                  >
                    {MODELS.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => { setModel(m); setModelOpen(false); }}
                        className="flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors hover:bg-[rgba(var(--echo-accent-rgb),0.08)]"
                      >
                        <div className="echo-text flex-1">
                          <div className="text-[13px] font-medium">{m.name}</div>
                          <div className="echo-muted text-[11.5px]">{m.desc}</div>
                        </div>
                        {model.id === m.id && (
                          <Check size={15} className="mt-1" style={{ color: "rgb(var(--echo-accent-rgb))" }} />
                        )}
                      </button>
                    ))}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          <div className="ml-auto flex items-center gap-1">
            <ToolBtn icon={Paperclip} label="Attach" />
            <ToolBtn icon={Mic} label="Voice" />

            <motion.button
              whileTap={{ scale: 0.88 }}
              onClick={busy ? onStop : onSubmit}
              disabled={!busy && !canSend}
              className="relative ml-1 flex h-9 w-9 items-center justify-center rounded-full transition-all"
            >
              <AnimatePresence mode="wait" initial={false}>
                {busy ? (
                  <motion.span
                    key="stop"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.5, opacity: 0 }}
                    className="echo-text flex h-9 w-9 items-center justify-center rounded-full echo-surface-2 border echo-border"
                  >
                    <Square size={14} className="fill-current" />
                  </motion.span>
                ) : (
                  <motion.span
                    key="send"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.5, opacity: 0 }}
                    className="flex h-9 w-9 items-center justify-center rounded-full text-white transition-opacity disabled:opacity-30 disabled:saturate-50"
                    style={{ background: "linear-gradient(135deg, rgb(var(--echo-accent-rgb)), rgb(var(--echo-accent-deep-rgb)))", boxShadow: canSend ? "0 4px 18px -2px rgba(124,77,255,0.7)" : "none" }}
                  >
                    <ArrowUp size={17} />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      </div>

      <p className="echo-muted mt-2.5 text-center text-[11px]">
        Echo can make mistakes. Verify important information.
      </p>
    </div>
  );
}

function ToolBtn({ icon: Icon, active, label }) {
  return (
    <motion.button
      whileHover={{ scale: 1.12 }}
      whileTap={{ scale: 0.9 }}
      title={label}
      aria-label={label}
      className={`flex h-8 w-8 items-center justify-center rounded-lg transition-colors ${
        active ? "text-[rgb(var(--echo-accent-rgb))]" : "echo-muted hover:echo-text"
      } hover:bg-[rgba(var(--echo-accent-rgb),0.08)]`}
    >
      <Icon size={16} />
    </motion.button>
  );
}