import { useRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUp, Square, Check, ChevronDown, Sparkles, Paperclip, Mic,
  MessageSquare, Image as ImageIcon, Music2,
} from "lucide-react";

const MODELS = [
  { id: "deepseek-chat", name: "3.5 Sonnet", desc: "Balanced speed & intelligence" },
  { id: "deepseek-reasoner", name: "Opus", desc: "Most capable, deeper reasoning" },
  { id: "deepseek-fast", name: "Haiku", desc: "Fastest for quick tasks" },
];

export default function ChatComposer({ value, onChange, onSubmit, onStop, busy, placeholder }) {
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
  const lit = focused || busy;

  return (
    <div className="relative mx-auto w-full max-w-3xl">
      {/* Glowing purple outline — the pill's signature edge */}
      <div
        className="pointer-events-none absolute -inset-[1.5px] rounded-[26px] transition-all duration-500"
        style={{
          background: `linear-gradient(135deg, rgba(139,92,246,${lit ? 0.6 : 0.3}), rgba(112,80,160,${lit ? 0.45 : 0.2}) 55%, transparent 100%)`,
          filter: `blur(${lit ? 9 : 6}px)`,
          opacity: lit ? 0.95 : 0.6,
        }}
      />
      <div
        className="pointer-events-none absolute inset-0 rounded-[25px]"
        style={{ boxShadow: `inset 0 0 0 1px rgba(112,80,160,${lit ? 0.55 : 0.3})` }}
      />

      <div
        className="relative rounded-[25px]"
        style={{ background: "rgba(26,26,28,0.82)", backdropFilter: "blur(24px) saturate(150%)" }}
      >
        <textarea
          ref={ref}
          rows={1}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          onKeyDown={handleKey}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={placeholder || "Ask AI anything or write your request..."}
          className="block w-full resize-none bg-transparent px-5 pt-4 pb-2 text-[15px] leading-relaxed text-white placeholder:text-[rgba(160,160,160,0.7)] focus:outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        />

        {/* toolbar */}
        <div className="flex items-center gap-1.5 px-3 pb-3 pt-1">
          <ToolBtn icon={MessageSquare} active label="Chat mode" />
          <ToolBtn icon={ImageIcon} label="Image" />
          <ToolBtn icon={Music2} label="Audio" />

          {/* Model selector — dark pill, orange sparkle */}
          <div className="relative ml-1">
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => setModelOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium text-white transition-colors"
              style={{
                background: "rgba(42,42,44,0.85)",
                borderColor: lit ? "rgba(139,92,246,0.35)" : "rgba(255,255,255,0.08)",
              }}
            >
              <Sparkles size={13} style={{ color: "#f97316" }} />
              {model.name}
              <motion.span animate={{ rotate: modelOpen ? 180 : 0 }} className="text-[#a0a0a0]">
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
                    transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
                    className="absolute bottom-full left-0 z-40 mb-2 w-64 rounded-xl border p-1.5 shadow-2xl"
                    style={{
                      background: "rgba(26,26,28,0.96)",
                      backdropFilter: "blur(24px)",
                      borderColor: "rgba(255,255,255,0.08)",
                    }}
                  >
                    {MODELS.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => { setModel(m); setModelOpen(false); }}
                        className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[rgba(139,92,246,0.1)]"
                      >
                        <div className="flex-1">
                          <div className="text-[13px] font-medium text-white">{m.name}</div>
                          <div className="text-[11.5px] text-[#a0a0a0]">{m.desc}</div>
                        </div>
                        {model.id === m.id && <Check size={15} className="mt-1" style={{ color: "#a78bfa" }} />}
                      </button>
                    ))}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <ToolBtn icon={Paperclip} label="Attach" />
            <ToolBtn icon={Mic} label="Voice" />

            {/* Send / stop — violet rounded-square with waveform bars */}
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={busy ? onStop : onSubmit}
              disabled={!busy && !canSend}
              className="relative ml-1 flex h-9 w-9 items-center justify-center rounded-[10px] transition-opacity disabled:opacity-30"
              style={{
                background: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
                boxShadow: canSend || busy ? "0 4px 16px -2px rgba(99,67,158,0.65)" : "none",
              }}
              aria-label={busy ? "Stop" : "Send"}
            >
              <AnimatePresence mode="wait" initial={false}>
                {busy ? (
                  <motion.span
                    key="stop"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.5, opacity: 0 }}
                    className="text-white"
                  >
                    <Square size={13} className="fill-current" />
                  </motion.span>
                ) : canSend ? (
                  <motion.span
                    key="send"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.5, opacity: 0 }}
                    className="text-white"
                  >
                    <ArrowUp size={17} />
                  </motion.span>
                ) : (
                  <motion.span
                    key="wave"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="flex items-end gap-[2px]"
                  >
                    {[7, 13, 10, 15, 9].map((h, i) => (
                      <motion.span
                        key={i}
                        className="w-[2px] rounded-full bg-white"
                        animate={{ height: [h, h * 1.6, h * 0.7, h] }}
                        transition={{
                          duration: 0.9,
                          ease: "easeInOut",
                          repeat: Infinity,
                          delay: i * 0.09,
                        }}
                        style={{ height: h }}
                      />
                    ))}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      </div>

      <p className="mt-2.5 text-center text-[11px] text-[#6b6b76]">
        HUDby AI can make mistakes. Verify important information.
      </p>
    </div>
  );
}

function ToolBtn({ icon: Icon, active, label }) {
  return (
    <motion.button
      whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
      title={label} aria-label={label}
      className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(139,92,246,0.08)]"
      style={{ color: active ? "#a78bfa" : "#6b6b76" }}
    >
      <Icon size={16} />
    </motion.button>
  );
}