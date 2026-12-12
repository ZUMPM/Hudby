import { useRef, useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUp, Square, FileCode2, Search } from "lucide-react";
import { base44 } from "@/api/base44Client";
import ConnectorPicker from "@/components/hudby/ConnectorPicker";
import ConnectorMentionDropdown from "@/components/hudby/ConnectorMentionDropdown";
import ConnectorTokenTextarea from "@/components/hudby/ConnectorTokenTextarea";
import VoiceButton from "@/components/hudby/VoiceButton";
import LatticeLoader from "@/components/hudby/LatticeLoader";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import { useChatPalette } from "./codePalette";
import ErrorGuideCard from "@/components/hudby/ErrorGuideCard";
import ConnectorText from "@/components/hudby/ConnectorText";
import { useT } from "@/lib/i18n";
import { useTypingPlaceholder } from "@/hooks/use-typing-placeholder";
import { ResponseCodeBlockFromMarkdown } from "@/components/hudby/ResponseCodeBlock";
import SourcesTrace, { splitSourcesSection } from "@/components/hudby/SourcesTrace";

// Lightweight chat for Code mode — no projects, no deploy, no connection requirements.
// The AI responds with code that appears in the playground panel.
export default function CodeModeChat({ messages, input, setInput, onSubmit, onStop, onRetry, busy, activityStatus, activeConnectors, onToggleConnector, botContext, onSelectBot, onClearBot, costTier = "low", onCostTierChange, webEnabled = true, onToggleWeb }) {
  const scrollRef = useRef(null);
  const textareaRef = useRef(null);
  const C = useChatPalette();
  const t = useT();
  const typingPlaceholder = useTypingPlaceholder([
    "Start typing here...",
    "What's your prompt?",
    "What should we build?",
    "Describe your idea...",
  ]);
  const [connectors, setConnectors] = useState([]);
  const [mention, setMention] = useState(null);
  // Build mode keeps the transcript quiet while tools run: users see a simple
  // working indicator, then the final assistant summary. Plan remains conversational.
  const displayMessages = costTier === "plan"
    ? messages
    : messages.filter((message) => (message.role === "assistant" && !message.tool_calls && !message.connector_id) || message.role === "error");

  useEffect(() => {
    base44.entities.ConnectorConnection.filter(
      { status: "connected" },
      { limit: 100, fields: ["provider_id", "provider_name", "favicon_url", "provider_url", "category"] }
    ).then((page) => setConnectors(page.items || [])).catch(() => {});
  }, []);

  const mentionItems = mention
    ? connectors.filter((c) => c.provider_name.toLowerCase().includes(mention.query.toLowerCase())).slice(0, 8)
    : [];

  const selectMention = (idx) => {
    const conn = mentionItems[idx];
    if (!conn) return;
    const before = input.slice(0, mention.start);
    const after = input.slice(mention.start + mention.trigger.length + mention.query.length);
    const insertText = `${mention.trigger}${conn.provider_name} `;
    setInput(before + insertText + after);
    if (!activeConnectors?.has(conn.id)) onToggleConnector?.(conn.id);
    setMention(null);
    setTimeout(() => {
      if (textareaRef.current) {
        textareaRef.current.focus();
        const pos = (before + insertText).length;
        textareaRef.current.setSelectionRange(pos, pos);
      }
    }, 0);
  };

  const detectMention = (val, cursorPos) => {
    const beforeCursor = val.slice(0, cursorPos);
    const m = beforeCursor.match(/(?:^|\s)([\/@])([\w.-]*)$/);
    if (m) {
      const trigger = m[1];
      const query = m[2];
      const start = cursorPos - trigger.length - query.length;
      setMention({ trigger, query, start, index: 0 });
    } else {
      setMention(null);
    }
  };

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + "px";
    }
  }, [input]);

  const handleKey = (e) => {
    if (mention && mentionItems.length > 0) {
      if (e.key === "ArrowDown") { e.preventDefault(); setMention((m) => ({ ...m, index: (m.index + 1) % mentionItems.length })); return; }
      if (e.key === "ArrowUp") { e.preventDefault(); setMention((m) => ({ ...m, index: (m.index - 1 + mentionItems.length) % mentionItems.length })); return; }
      if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); selectMention(mention.index); return; }
      if (e.key === "Escape") { e.preventDefault(); setMention(null); return; }
    }
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      if (!busy && input.trim()) onSubmit();
    }
  };

  return (
    <div className="hudby-code-chat-panel hudby-border flex h-full flex-col border-r">
      <div ref={scrollRef} className="hudby-scroll flex-1 overflow-y-auto px-4 py-4">
        {displayMessages.length === 0 && !busy ? (
          <div className="flex h-full flex-col items-center justify-center px-2 text-center">
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            >
              <HudbyLogo size={48} glow />
            </motion.div>
            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.18 }}
              className="mt-4 text-[12px] font-light"
              style={{ color: "rgb(var(--hudby-muted-rgb))", letterSpacing: "0.02em" }}
            >
              {t("code.welcomeHudby")}
            </motion.p>
            <motion.h2
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.24, duration: 0.45 }}
              className="mt-1.5 text-center text-[20px] font-semibold tracking-tight hudby-text-bright"
            >
              {t("code.writePureCode")}
            </motion.h2>
            <p className="hudby-muted mt-2 max-w-[260px] text-[12.5px] leading-relaxed">
              {t("code.codeModeHint")}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <AnimatePresence>
              {displayMessages.map((m, i) => (
                <ChatMessage key={i} message={m} onRetry={!busy && i === messages.length - 1 ? onRetry : undefined} />
              ))}
            </AnimatePresence>
            {busy && (
              <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
                <div
                  className="hudby-surface hudby-border flex items-center gap-2.5 rounded-2xl rounded-bl-md border px-3.5 py-2.5"
                  role="status"
                  aria-label="Code generation in progress"
                  title="This request cannot be cancelled after it has been submitted."
                >
                  <LatticeLoader status="working" label={activityStatus || t("code.writingCode")} pattern="sweep" grid={4} cellSize={3} fontSize={14} step={75} gap={1} glowColor="#220e43" />
                </div>
              </motion.div>
            )}
          </div>
        )}
      </div>

      {/* Input — matches the home chat composer palette */}
      <div className="px-3 py-3">
        <div
          className={`rounded-2xl transition-all duration-300 hudby-liquid-border ${input ? "is-lit" : ""}`}
          style={{
            background: "rgba(var(--hudby-surface-rgb) / 0.55)",
            backdropFilter: "blur(24px) saturate(150%)",
            WebkitBackdropFilter: "blur(24px) saturate(150%)",
            border: `1px solid ${input ? "transparent" : "rgb(var(--hudby-border-rgb) / 0.3)"}`,
            boxShadow: input ? "0 4px 12px -4px rgba(0,0,0,0.35)" : "none",
          }}
        >
          <div className="relative z-10 flex items-start gap-2 px-3 pt-2.5 pb-1">
            <ConnectorTokenTextarea
              ref={textareaRef}
              value={input}
              onChange={(e) => { setInput(e.target.value); detectMention(e.target.value, e.target.selectionStart); }}
              onKeyDown={handleKey}
              onBlur={() => setTimeout(() => setMention(null), 150)}
              placeholder={typingPlaceholder}
              rows={3}
              disabled={busy}
              connectors={connectors}
              wrapperClassName="flex-1 min-w-0"
              textareaClassName="py-1 px-0 text-[13.5px] leading-relaxed outline-none hudby-typing-placeholder disabled:opacity-50 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              textareaStyle={{ maxHeight: "200px" }}
              overlayClassName="py-1 px-0 text-[13.5px] leading-relaxed"
              overlayStyle={{ color: C.text }}
            />
            {mention && mentionItems.length > 0 && (
              <ConnectorMentionDropdown
                items={mentionItems}
                activeIndex={mention.index}
                onSelect={selectMention}
                onHover={(i) => setMention((m) => ({ ...m, index: i }))}
              />
            )}
            {busy ? (
              onStop ? (
                <button
                  type="button"
                  onClick={onStop}
                  title="Stop generation"
                  aria-label="Stop generation"
                  className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors"
                  style={{ background: "rgba(var(--hudby-danger-rgb),0.1)", color: "rgb(var(--hudby-danger-rgb))" }}
                >
                  <Square size={14} fill="currentColor" />
                </button>
              ) : null
            ) : (
              <button type="button" onClick={onSubmit} disabled={!input.trim()} className="hudby-glass-btn group mt-0.5 h-8 w-8 shrink-0 p-0">
                <ArrowUp size={15} strokeWidth={2.4} className="transition-transform duration-300 ease-out group-hover:rotate-90" />
              </button>
            )}
          </div>
          <div className="relative z-10 flex items-center justify-between gap-2 px-3 pb-2 pt-1">
            <div className="flex items-center gap-1">
              <button type="button" disabled={busy} onClick={onToggleWeb} title={webEnabled ? "Web search enabled" : "Web search disabled"} aria-pressed={webEnabled} className={`flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium ${webEnabled ? "hudby-text-bright hudby-surface-3" : "hudby-muted"}`}><Search size={13}/><span>Search</span></button>
              <ConnectorPicker activeConnectors={activeConnectors} onToggle={onToggleConnector} />
            </div>
            <div className="flex items-center gap-2">
              <div role="group" aria-label="Code mode" className="hudby-border flex items-center gap-1 rounded-lg border p-1"><button type="button" disabled={busy} onClick={() => onCostTierChange?.("low")} aria-pressed={costTier === "low"} title="Build and make changes to your project" className={`rounded-md px-2.5 py-1 text-[10px] font-semibold ${costTier === "low" ? "hudby-accent-bg text-white" : "hudby-muted"}`}>Build</button><button type="button" disabled={busy} onClick={() => onCostTierChange?.("plan")} aria-pressed={costTier === "plan"} title="Discuss and plan without making any project changes" className={`rounded-md px-2.5 py-1 text-[10px] font-semibold ${costTier === "plan" ? "hudby-accent-bg text-white" : "hudby-muted"}`}>Plan</button></div>
              <VoiceButton value={input} onChange={setInput} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function ChatMessage({ message, onRetry }) {
  const t = useT();
  const { role, text, code } = message;
  const responseContent = role === "assistant" ? splitSourcesSection(text) : { body: text, sources: [] };

  if (role === "user") {
    return (
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-end">
        <div
          className="max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white"
          style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.9), rgba(109,40,217,0.8))" }}
        >
          <ConnectorText text={text} />
        </div>
      </motion.div>
    );
  }

  if (role === "error") {
    return (
      <div className="space-y-2">
        {message.thinking_status && <LatticeLoader status={message.thinking_status} label="Code generation" elapsed={message.thinking_elapsed} pattern="sweep" grid={4} cellSize={3} fontSize={14} step={75} gap={1} glowColor="#220e43" />}
        <ErrorGuideCard code={code} message={text} onRetry={onRetry} retryLabel={t("code.tryAgain")} />
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start">
      <div className="hudby-code-assistant-response max-w-[94%] min-w-0">
        {message.thinking_status && <div className="mb-2"><LatticeLoader status={message.thinking_status} label="Code generated" elapsed={message.thinking_elapsed} pattern="sweep" grid={4} cellSize={3} fontSize={14} step={75} gap={1} glowColor="#220e43" /></div>}
        <ReactMarkdown
          components={{
            pre: ({ children }) => <ResponseCodeBlockFromMarkdown>{children}</ResponseCodeBlockFromMarkdown>,

          }}
        >{responseContent.body}</ReactMarkdown>
        <SourcesTrace sources={responseContent.sources} />
        {Array.isArray(message.worked_on) && message.worked_on.length > 0 && (
          <div className="mt-3 border-t pt-2 hudby-border">
            <div className="mb-1.5 flex items-center gap-1.5 text-[10px] font-medium hudby-muted">
              <FileCode2 size={11} /> Worked on
            </div>
            <div className="flex flex-wrap gap-1.5">
              {message.worked_on.slice(0, 12).map((path) => (
                <span key={path} className="max-w-full truncate rounded-md border px-2 py-1 text-[10px] hudby-border hudby-surface-2 hudby-muted" title={path}>{path}</span>
              ))}
              {message.worked_on.length > 12 && <span className="px-1 py-1 text-[10px] hudby-muted">+{message.worked_on.length - 12} more</span>}
            </div>
          </div>
        )}
      </div>
    </motion.div>
  );
}