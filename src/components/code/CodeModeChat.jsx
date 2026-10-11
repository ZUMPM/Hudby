import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUp, Square, Sparkles, AlertCircle } from "lucide-react";
import CodeModelPicker from "./CodeModelPicker";

// Lightweight chat for Code mode — no projects, no deploy, no connection requirements.
// The AI responds with code that appears in the playground panel.
export default function CodeModeChat({ messages, input, setInput, onSubmit, onStop, busy, model, setModel }) {
  const scrollRef = useRef(null);
  const textareaRef = useRef(null);

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 120) + "px";
    }
  }, [input]);

  const handleKey = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!busy && input.trim()) onSubmit();
    }
  };

  return (
    <div className="hudby-border flex h-full flex-col border-r">
      <div className="hudby-border flex items-center gap-2 border-b px-4 py-2.5">
        <div className="flex h-6 w-6 items-center justify-center rounded-lg" style={{ background: "rgba(var(--hudby-accent-rgb),0.1)" }}>
          <Sparkles size={13} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        </div>
        <span className="hudby-text-bright text-[13px] font-semibold">Code Assistant</span>
      </div>

      <div ref={scrollRef} className="hudby-scroll flex-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5 }}
              className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
              style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.15), rgba(109,40,217,0.08))" }}
            >
              <Sparkles size={26} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </motion.div>
            <h3 className="hudby-text-bright text-[16px] font-semibold tracking-tight">Write pure code</h3>
            <p className="hudby-muted mt-1.5 max-w-[260px] text-[13px] leading-relaxed">
              Describe what you want and I'll write the code. Preview it live, edit it, and ask me to fix anything.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <AnimatePresence>
              {messages.map((m, i) => (
                <ChatMessage key={i} message={m} />
              ))}
            </AnimatePresence>
            {busy && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
                <div className="hudby-surface hudby-border flex items-center gap-2 rounded-2xl rounded-bl-md border px-3.5 py-2.5">
                  <div className="h-3 w-3 animate-spin rounded-full border-2" style={{ borderColor: "rgba(var(--hudby-accent-rgb),0.2)", borderTopColor: "rgb(var(--hudby-accent-rgb))" }} />
                  <span className="hudby-muted text-[13px]">Writing code...</span>
                </div>
              </motion.div>
            )}
          </div>
        )}
      </div>

      {/* Input — matches the main chat composer style */}
      <div className="hudby-border border-t px-3 py-3">
        <div
          className="rounded-2xl transition-all"
          style={{
            background: "rgb(var(--hudby-surface-rgb))",
            border: `1px solid ${input ? "rgba(var(--hudby-accent-rgb),0.3)" : "rgba(var(--hudby-border-rgb),0.5)"}`,
          }}
        >
          <div className="flex items-start gap-2 px-3 pt-2.5 pb-1">
            <Sparkles size={15} className="mt-1 shrink-0" style={{ color: "rgb(var(--hudby-accent-rgb))", opacity: 0.7 }} />
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKey}
              placeholder="Describe what you want to build..."
              rows={1}
              disabled={busy}
              className="hudby-text hudby-scroll flex-1 resize-none bg-transparent py-1 text-[13.5px] outline-none placeholder:hudby-muted disabled:opacity-50"
              style={{ maxHeight: "120px" }}
            />
            {busy ? (
              <button
                onClick={onStop}
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
                style={{ background: "rgba(var(--hudby-danger-rgb),0.1)", color: "rgb(var(--hudby-danger-rgb))" }}
              >
                <Square size={14} fill="currentColor" />
              </button>
            ) : (
              <button
                onClick={onSubmit}
                disabled={!input.trim()}
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white transition-opacity disabled:opacity-30"
                style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
              >
                <ArrowUp size={15} />
              </button>
            )}
          </div>
          <div className="flex items-center justify-between gap-2 px-3 pb-2 pt-1">
            <p className="hudby-muted text-[10.5px]">Pure code mode — no deployment, just write and preview.</p>
            <CodeModelPicker value={model} onChange={setModel} disabled={busy} />
          </div>
        </div>
      </div>
    </div>
  );
}

function ChatMessage({ message }) {
  const { role, text } = message;

  if (role === "user") {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
        <div
          className="max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white"
          style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.9), rgba(109,40,217,0.8))" }}
        >
          {text}
        </div>
      </motion.div>
    );
  }

  if (role === "error") {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
        <div
          className="flex items-start gap-2 rounded-2xl px-3.5 py-2.5"
          style={{ background: "rgba(var(--hudby-danger-rgb),0.06)", border: "1px solid rgba(var(--hudby-danger-rgb),0.2)" }}
        >
          <AlertCircle size={14} className="mt-0.5 shrink-0" style={{ color: "rgb(var(--hudby-danger-rgb))" }} />
          <p className="text-[13px] leading-relaxed" style={{ color: "rgb(var(--hudby-danger-rgb))" }}>{text}</p>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
      <div className="hudby-surface hudby-border max-w-[90%] rounded-2xl rounded-bl-md border px-3.5 py-2.5">
        <p className="hudby-text text-[13px] leading-relaxed whitespace-pre-wrap">{text}</p>
      </div>
    </motion.div>
  );
}