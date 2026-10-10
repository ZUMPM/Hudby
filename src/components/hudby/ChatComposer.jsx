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
  const lit = focused || busy || canSend;

  return (
    <div className="relative mx-auto w-full max-w-3xl">
      {/* Soft-focus purple halo — the signature glow edge */}
      <motion.div
        className="pointer-events-none absolute -inset-[2px] rounded-[26px]"
        animate={{ opacity: lit ? 1 : 0.55 }}
        transition={{ duration: 0.5, ease: "easeOut" }}
        style={{
          background:
            "radial-gradient(120% 140% at 50% 0%, rgba(139,92,246,0.55) 0%, rgba(139,92,246,0.18) 40%, transparent 72%)",
          filter: `blur(${lit ? 11 : 7}px)`,
        }}
      />
      {/* Crisp inner hairline */}
      <div
        className="pointer-events-none absolute inset-0 rounded-[25px]"
        style={{ boxShadow: `inset 0 0 0 1px rgba(139,92,246,${lit ? 0.4 : 0.16})` }}
      />

      <div
        className="relative rounded-[25px] transition-shadow"
        style={{
          background: "rgba(20,20,23,0.86)",
          backdropFilter: "blur(28px) saturate(160%)",
          boxShadow: lit ? "0 12px 40px -12px rgba(76,29,149,0.35)" : "0 8px 28px -16px rgba(0,0,0,0.5)",
        }}
      >
        {/* Input row — sparkle icon + textarea */}
        <div className="flex items-start gap-2.5 px-5 pt-4 pb-1">
          <motion.div
            animate={{ opacity: lit ? 1 : 0.55, scale: lit ? 1 : 0.94 }}
            transition={{ duration: 0.4 }}
            className="mt-[3px] shrink-0"
          >
            <Sparkles size={17} style={{ color: "#a78bfa" }} />
          </motion.div>
          <textarea
            ref={ref}
            rows={1}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKey}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder={placeholder || "Ask AI anything or write your request..."}
            className="block w-full resize-none bg-transparent text-[15px] leading-relaxed text-white placeholder:text-[rgba(150,150,160,0.65)] focus:outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          />
        </div>

        {/* toolbar */}
        <div className="flex items-center gap-1 px-3 pb-3 pt-1.5">
          <ToolBtn icon={MessageSquare} active label="Chat mode" />
          <ToolBtn icon={ImageIcon} label="Image" />
          <ToolBtn icon={Music2} label="Audio" />

          {/* Model selector — dark pill, violet sparkle */}
          <div className="relative ml-1">
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => setModelOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium text-white/90 transition-colors"
              style={{
                background: "rgba(38,38,42,0.85)",
                borderColor: lit ? "rgba(139,92,246,0.3)" : "rgba(255,255,255,0.07)",
              }}
            >
              <Sparkles size={12} style={{ color: "#c4b5fd" }} />
              {model.name}
              <motion.span animate={{ rotate: modelOpen ? 180 : 0 }} className="text-[#888]">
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
                      background: "rgba(20,20,23,0.97)",
                      backdropFilter: "blur(28px)",
                      borderColor: "rgba(139,92,246,0.18)",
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
                          <div className="text-[11.5px] text-[#999]">{m.desc}</div>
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

            {/* Send / stop — violet gradient with waveform bars */}
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={busy ? onStop : onSubmit}
              disabled={!busy && !canSend}
              className="relative ml-1 flex h-9 w-9 items-center justify-center rounded-[10px] transition-opacity disabled:opacity-25"
              style={{
                background: "linear-gradient(135deg, #8b5cf6, #6d28d9)",
                boxShadow: canSend || busy ? "0 4px 18px -2px rgba(109,40,217,0.7)" : "none",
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
                    <ArrowUp size={17} strokeWidth={2.4} />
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
                        transition={{ duration: 0.9, ease: "easeInOut", repeat: Infinity, delay: i * 0.09 }}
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
        Echo AI can make mistakes. Verify important information.
      </p>
    </div>
  );
}

function ToolBtn({ icon: Icon, active, label }) {
  return (
    <motion.button
      whileHover={{ scale: 1.1 }} whileTap={{ scale: 0.9 }}
      title={label} aria-label={label}
      className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(139,92,246,0.1)]"
      style={{ color: active ? "#a78bfa" : "#6b6b76" }}
    >
      <Icon size={16} />
    </motion.button>
  );
}