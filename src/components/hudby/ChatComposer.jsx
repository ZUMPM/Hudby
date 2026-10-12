import { useRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUp, Square, Check, ChevronDown, Sparkles, Zap, Brain,
} from "lucide-react";
import ConnectorPicker from "./ConnectorPicker";
import BotPicker from "./BotPicker";
import LinkPicker from "./LinkPicker";
import VoiceButton from "./VoiceButton";

const MODELS = [
  { id: "deepseek-flash", name: "Flash", desc: "Fast & balanced for everyday tasks", icon: Zap },
  { id: "deepseek-v4-pro", name: "Pro", desc: "Most capable, deeper reasoning", icon: Brain },
];

// Reference palette — muted dark purple-grey
const C = {
  bg: "#16131c",
  border: "#2c2738",
  borderLit: "#3d3550",
  placeholder: "#7b7585",
  sparkle: "#a695c5",
  icon: "#8b839b",
  iconActive: "#a695c5",
  pillBg: "#231f2b",
  pillBorder: "#2c2738",
  send: "#4a3875",
  sendLit: "#5b4496",
  footer: "#55505e",
};

export default function ChatComposer({
  value, onChange, onSubmit, onStop, busy, placeholder, modelId, onModelChange,
  activeConnectors, onToggleConnector, botContext, onSelectBot, onClearBot, onEnabledUrlsChange,
}) {
  const ref = useRef(null);
  const [focused, setFocused] = useState(false);
  const model = MODELS.find((m) => m.id === modelId) || MODELS[0];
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
  const ModelIcon = model.icon;

  return (
    <div className="relative mx-auto w-full max-w-3xl">
      <div
        className="relative rounded-[26px] transition-all duration-300"
        style={{
          background: C.bg,
          border: `1px solid ${lit ? C.borderLit : C.border}`,
          boxShadow: lit
            ? "0 10px 40px -16px rgba(74,56,117,0.5), 0 0 0 1px rgba(74,56,117,0.15)"
            : "0 6px 24px -14px rgba(0,0,0,0.6)",
        }}
      >
        {/* Input row — sparkle icon + textarea */}
        <div className="flex items-start gap-2.5 px-5 pt-4 pb-1">
          <motion.div
            animate={{ opacity: lit ? 1 : 0.7 }}
            transition={{ duration: 0.3 }}
            className="mt-[3px] shrink-0"
          >
            <Sparkles size={17} style={{ color: C.sparkle }} />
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
            className="block w-full resize-none bg-transparent text-[15px] leading-relaxed text-[#e0dce8] placeholder:text-[#7b7585] focus:outline-none [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          />
        </div>

        {/* toolbar */}
        <div className="flex items-center gap-1 px-3 pb-3 pt-1.5">
          <ConnectorPicker activeConnectors={activeConnectors} onToggle={onToggleConnector} />
          <BotPicker botContext={botContext} onSelect={onSelectBot} onClear={onClearBot} />
          <LinkPicker onEnabledUrlsChange={onEnabledUrlsChange} />

          {/* Model selector */}
          <div className="relative ml-1">
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => setModelOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-[12.5px] font-medium transition-colors"
              style={{
                background: C.pillBg,
                borderColor: lit ? C.borderLit : C.pillBorder,
                color: "#cfc9d8",
              }}
            >
              <ModelIcon size={12} style={{ color: C.sparkle }} />
              {model.name}
              <motion.span animate={{ rotate: modelOpen ? 180 : 0 }} style={{ color: C.icon }}>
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
                    style={{ background: C.bg, borderColor: C.border }}
                  >
                    {MODELS.map((m) => {
                      const MIcon = m.icon;
                      return (
                        <button
                          key={m.id}
                          onClick={() => { onModelChange?.(m.id); setModelOpen(false); }}
                          className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[rgba(74,56,117,0.25)]"
                        >
                          <MIcon size={15} className="mt-0.5" style={{ color: C.sparkle }} />
                          <div className="flex-1">
                            <div className="text-[13px] font-medium text-white">{m.name}</div>
                            <div className="text-[11.5px]" style={{ color: C.placeholder }}>{m.desc}</div>
                          </div>
                          {model.id === m.id && <Check size={15} className="mt-1" style={{ color: C.sparkle }} />}
                        </button>
                      );
                    })}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          <div className="ml-auto flex items-center gap-1.5">
            <VoiceButton value={value} onChange={onChange} />

            {/* Send / stop — glassmorphism, arrow rotates on hover */}
            <motion.button
              whileTap={{ scale: 0.92 }}
              onClick={busy ? onStop : onSubmit}
              disabled={!busy && !canSend}
              className="group relative ml-1 flex h-9 w-9 items-center justify-center overflow-hidden rounded-[10px] transition-all duration-300 disabled:cursor-default"
              style={{
                background: canSend || busy
                  ? "linear-gradient(180deg, rgba(177,151,252,0.98) 0%, rgba(139,92,246,0.9) 42%, rgba(109,40,217,0.85) 100%)"
                  : "rgba(74,56,117,0.18)",
                backdropFilter: "blur(14px)",
                WebkitBackdropFilter: "blur(14px)",
                border: `1px solid ${canSend || busy ? "rgba(196,170,255,0.6)" : "rgba(74,56,117,0.3)"}`,
                boxShadow: canSend || busy
                  ? "0 8px 26px -5px rgba(124,58,237,0.65), 0 2px 6px rgba(0,0,0,0.25), inset 0 1.5px 0 rgba(255,255,255,0.55), inset 0 -2px 3px rgba(60,30,110,0.4)"
                  : "inset 0 1px 0 rgba(255,255,255,0.05)",
                opacity: canSend || busy ? 1 : 0.55,
              }}
              aria-label={busy ? "Stop" : "Send"}
            >
              {/* Chrome sheen — top highlight + diagonal light streak, only when active */}
              {(canSend || busy) && (
                <span className="pointer-events-none absolute inset-0">
                  <span
                    className="absolute inset-0"
                    style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.5) 0%, rgba(255,255,255,0.08) 38%, rgba(255,255,255,0) 55%)" }}
                  />
                  <span
                    className="absolute inset-0 transition-transform duration-700 ease-out group-hover:translate-x-[8px]"
                    style={{ background: "linear-gradient(115deg, rgba(255,255,255,0) 38%, rgba(255,255,255,0.35) 50%, rgba(255,255,255,0) 62%)" }}
                  />
                </span>
              )}
              <AnimatePresence mode="wait" initial={false}>
                {busy ? (
                  <motion.span
                    key="stop"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.5, opacity: 0 }}
                    className="relative text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]"
                  >
                    <Square size={13} className="fill-current" />
                  </motion.span>
                ) : canSend ? (
                  <motion.span
                    key="send"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    exit={{ scale: 0.5, opacity: 0 }}
                    className="relative text-white drop-shadow-[0_1px_2px_rgba(60,30,110,0.5)]"
                  >
                    <ArrowUp
                      size={17}
                      strokeWidth={2.4}
                      className="transition-transform duration-300 ease-out group-hover:rotate-90"
                    />
                  </motion.span>
                ) : (
                  <motion.span
                    key="idle"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="relative"
                    style={{ color: "rgba(200,190,225,0.45)" }}
                  >
                    <ArrowUp size={16} strokeWidth={2} />
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          </div>
        </div>
      </div>

      <p className="mt-2.5 text-center text-[11px]" style={{ color: C.footer }}>
        Echo AI can make mistakes. Verify important information.
      </p>
    </div>
  );
}