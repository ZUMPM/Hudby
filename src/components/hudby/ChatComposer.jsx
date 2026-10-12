import { useRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowUp, Square, Check, ChevronDown, Sparkles, Paperclip, Mic,
} from "lucide-react";
import ConnectorPicker from "./ConnectorPicker";
import BotPicker from "./BotPicker";

const MODELS = [
  { id: "deepseek-flash", name: "Flash", desc: "Fast & balanced for everyday tasks" },
  { id: "deepseek-v4-pro", name: "Pro", desc: "Most capable, deeper reasoning" },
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
  activeConnectors, onToggleConnector, botContext, onSelectBot, onClearBot,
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

          {/* Model selector */}
          <div className="relative ml-1">
            <motion.button
              whileTap={{ scale: 0.96 }}
              onClick={() => setModelOpen((o) => !o)}
              className="flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-medium transition-colors"
              style={{
                background: C.pillBg,
                borderColor: lit ? C.borderLit : C.pillBorder,
                color: "#cfc9d8",
              }}
            >
              <Sparkles size={12} style={{ color: C.sparkle }} />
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
                    style={{
                      background: C.bg,
                      borderColor: C.border,
                    }}
                  >
                    {MODELS.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => { onModelChange?.(m.id); setModelOpen(false); }}
                        className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[rgba(74,56,117,0.25)]"
                      >
                        <div className="flex-1">
                          <div className="text-[13px] font-medium text-white">{m.name}</div>
                          <div className="text-[11.5px]" style={{ color: C.placeholder }}>{m.desc}</div>
                        </div>
                        {model.id === m.id && <Check size={15} className="mt-1" style={{ color: C.sparkle }} />}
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

            {/* Send / stop */}
            <motion.button
              whileTap={{ scale: 0.9 }}
              onClick={busy ? onStop : onSubmit}
              disabled={!busy && !canSend}
              className="relative ml-1 flex h-9 w-9 items-center justify-center rounded-[10px] transition-all disabled:opacity-30"
              style={{
                background: canSend || busy ? C.sendLit : C.send,
                boxShadow: canSend || busy ? "0 4px 16px -3px rgba(74,56,117,0.7)" : "none",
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

      <p className="mt-2.5 text-center text-[11px]" style={{ color: C.footer }}>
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
      className="flex h-8 w-8 items-center justify-center rounded-lg transition-colors hover:bg-[rgba(74,56,117,0.2)]"
      style={{ color: active ? C.iconActive : C.icon }}
    >
      <Icon size={16} />
    </motion.button>
  );
}