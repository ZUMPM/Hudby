import { useRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUp, Square, Check, ChevronDown, FileCode, GitBranch, Rocket, Sparkles, Search, ShieldCheck, Zap, Brain } from "lucide-react";
import { base44 } from "@/api/base44Client";
import CodeSuggestions from "./CodeSuggestions";
import CodePermissionPopup from "./CodePermissionPopup";
import CodeContinueButton from "./CodeContinueButton";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import ConnectorPicker from "@/components/hudby/ConnectorPicker";
import ConnectorMentionDropdown from "@/components/hudby/ConnectorMentionDropdown";
import BotPicker from "@/components/hudby/BotPicker";
import LinkPicker from "@/components/hudby/LinkPicker";
import ConnectorTokenTextarea from "@/components/hudby/ConnectorTokenTextarea";
import VoiceButton from "@/components/hudby/VoiceButton";
import { useChatPalette } from "./codePalette";
import ErrorGuideCard from "@/components/hudby/ErrorGuideCard";
import { useT } from "@/lib/i18n";
import { useTypingPlaceholder } from "@/hooks/use-typing-placeholder";

const MODELS = [
  { id: "deepseek-flash", name: "Flash", descKey: "model.flash.desc", icon: Zap },
  { id: "deepseek-v4-pro", name: "Pro", descKey: "model.pro.desc", icon: Brain },
];

export default function CodeChatPanel({
  messages, input, setInput, onSubmit, onStop, busy, model, setModel,
  projects, activeProject, onSelectProject, onNewProject, loadingProjects,
  connections, selectedHosting, permissionRequest, onApprovePermission, onDenyPermission, onContinue,
  activeConnectors, onToggleConnector, botContext, onSelectBot, onClearBot, onEnabledUrlsChange,
}) {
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
  const [focused, setFocused] = useState(false);
  const [modelOpen, setModelOpen] = useState(false);

  const currentModel = MODELS.find((m) => m.id === model) || MODELS[0];
  const ModelIcon = currentModel.icon;
  const canSend = input.trim().length > 0 && canBuild;
  const lit = (focused || busy) && canBuild;

  const githubConnected = !!connections?.github;
  const hostingConnected = !!connections?.[selectedHosting];
  const canBuild = githubConnected && hostingConnected;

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
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }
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
      if (!busy && input.trim() && canBuild) onSubmit();
    }
  };

  const handlePick = (prompt) => {
    if (!canBuild) return;
    setInput(prompt);
    setTimeout(() => {
      if (textareaRef.current) textareaRef.current.focus();
    }, 0);
  };

  return (
    <div className="hudby-border flex h-full flex-col border-r">
      {/* Messages */}
      <div ref={scrollRef} className="hudby-scroll flex-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-2 text-center">
            <motion.div
              initial={{ scale: 0.85, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
              className="drop-shadow-[0_0_20px_rgba(139,92,246,0.4)]"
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
              {canBuild ? t("code.welcomeHudby") : t("code.completeSetup")}
            </motion.p>
            <motion.h2
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.24, duration: 0.45 }}
              className="mt-1.5 text-center text-[20px] font-semibold tracking-tight hudby-text-bright"
            >
              {canBuild ? t("code.whatToBuild") : t("code.toStartBuilding")}
            </motion.h2>
            {canBuild && (
              <motion.div
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.32 }}
                className="mt-6 w-full max-w-[300px]"
              >
                <CodeSuggestions onPick={handlePick} />
              </motion.div>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <AnimatePresence>
              {messages.map((m, i) => (
                <Message key={i} message={m} onRetry={!busy && activeProject && i === messages.length - 1 ? onContinue : undefined} />
              ))}
            </AnimatePresence>
            {!busy && activeProject && onContinue && messages[messages.length - 1]?.role === "progress" && messages[messages.length - 1]?.type === "resume" && (
              <CodeContinueButton onClick={onContinue} />
            )}
            {permissionRequest && (
              <CodePermissionPopup
                request={permissionRequest}
                onApprove={() => onApprovePermission()}
                onDeny={() => onDenyPermission()}
              />
            )}
          </div>
        )}
      </div>

      {/* Input — matches the home chat composer */}
      <div className="border-t px-3 py-3" style={{ borderColor: C.border }}>
        <div
          className="relative rounded-[26px] transition-all duration-300"
          style={{
            background: C.bg,
            border: `1px solid ${lit ? C.borderLit : C.border}`,
            boxShadow: lit ? C.shadowLit : C.shadowRest,
          }}
        >
          {/* Input row — sparkle icon + textarea */}
          <div className="relative flex items-start gap-2.5 px-5 pt-4 pb-1">
            <motion.div
              animate={{ opacity: lit ? 1 : 0.7 }}
              transition={{ duration: 0.3 }}
              className="mt-[3px] shrink-0"
            >
              <Sparkles size={17} style={{ color: C.sparkle }} />
            </motion.div>
            <ConnectorTokenTextarea
              ref={textareaRef}
              value={input}
              onChange={(e) => { setInput(e.target.value); detectMention(e.target.value, e.target.selectionStart); }}
              onKeyDown={handleKey}
              onFocus={() => setFocused(true)}
              onBlur={() => { setFocused(false); setTimeout(() => setMention(null), 150); }}
              placeholder={canBuild ? typingPlaceholder : t("code.connectToStart")}
              rows={1}
              disabled={busy || !canBuild}
              connectors={connectors}
              wrapperClassName="flex-1 min-w-0"
              textareaClassName="text-[15px] leading-relaxed p-0 hudby-typing-placeholder focus:outline-none disabled:opacity-50 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              overlayClassName="text-[15px] leading-relaxed p-0"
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
                  color: "rgb(var(--hudby-text-rgb))",
                }}
              >
                <ModelIcon size={12} style={{ color: C.sparkle }} />
                {currentModel.name}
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
                            onClick={() => { setModel(m.id); setModelOpen(false); }}
                            className="flex w-full items-start gap-2.5 rounded-lg px-2.5 py-2 text-left transition-colors hover:bg-[rgba(74,56,117,0.25)]"
                          >
                            <MIcon size={15} className="mt-0.5" style={{ color: C.sparkle }} />
                            <div className="flex-1">
                              <div className="hudby-text-bright text-[13px] font-medium">{m.name}</div>
                              <div className="text-[11.5px]" style={{ color: C.muted }}>{t(m.descKey)}</div>
                            </div>
                            {model === m.id && <Check size={15} className="mt-1" style={{ color: C.sparkle }} />}
                          </button>
                        );
                      })}
                    </motion.div>
                  </>
                )}
              </AnimatePresence>
            </div>

            <div className="ml-auto flex items-center gap-1.5">
              <VoiceButton value={input} onChange={setInput} />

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
                  border: `1px solid ${canSend || busy ? "rgba(196,170,255,0.32)" : "rgba(74,56,117,0.3)"}`,
                  boxShadow: canSend || busy
                    ? "0 5px 16px -5px rgba(124,58,237,0.42), inset 0 1px 0 rgba(255,255,255,0.3), inset 0 -2px 3px rgba(60,30,110,0.35)"
                    : "inset 0 1px 0 rgba(255,255,255,0.05)",
                  opacity: canSend || busy ? 1 : 0.55,
                }}
                aria-label={busy ? "Stop" : "Send"}
              >
                {(canSend || busy) && (
                  <span className="pointer-events-none absolute inset-0">
                    <span className="absolute inset-0" style={{ background: "linear-gradient(180deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.04) 40%, rgba(255,255,255,0) 58%)" }} />
                    <span className="absolute inset-0 transition-transform duration-700 ease-out group-hover:translate-x-[8px]" style={{ background: "linear-gradient(115deg, rgba(255,255,255,0) 40%, rgba(255,255,255,0.16) 50%, rgba(255,255,255,0) 60%)" }} />
                  </span>
                )}
                <AnimatePresence mode="wait" initial={false}>
                  {busy ? (
                    <motion.span key="stop" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} className="relative text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]">
                      <Square size={13} className="fill-current" />
                    </motion.span>
                  ) : canSend ? (
                    <motion.span key="send" initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0.5, opacity: 0 }} className="relative text-white drop-shadow-[0_1px_2px_rgba(60,30,110,0.5)]">
                      <ArrowUp size={17} strokeWidth={2.4} className="transition-transform duration-300 ease-out group-hover:rotate-90" />
                    </motion.span>
                  ) : (
                    <motion.span key="idle" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="relative" style={{ color: "rgba(200,190,225,0.45)" }}>
                      <ArrowUp size={16} strokeWidth={2} />
                    </motion.span>
                  )}
                </AnimatePresence>
              </motion.button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function Message({ message, onRetry }) {
  const t = useT();
  const { role, text, type, file_path } = message;

  if (role === "user") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex justify-end"
      >
        <div
          className="max-w-[85%] rounded-2xl rounded-br-md px-3.5 py-2.5 text-[13.5px] leading-relaxed text-white"
          style={{ background: "linear-gradient(135deg, rgba(139,92,246,0.9), rgba(109,40,217,0.8))" }}
        >
          {text}
        </div>
      </motion.div>
    );
  }

  if (role === "assistant") {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex justify-start"
      >
        <div className="hudby-surface hudby-border max-w-[90%] rounded-2xl rounded-bl-md border px-3.5 py-2.5">
          <p className="hudby-text text-[13px] leading-relaxed whitespace-pre-wrap">{text}</p>
        </div>
      </motion.div>
    );
  }

  if (role === "error") {
    return <ErrorGuideCard code={type} message={text} onRetry={onRetry} retryLabel={t("code.continue")} />;
  }

  // Progress message
  const icons = {
    plan: Sparkles,
    repo: GitBranch,
    file: FileCode,
    deploy: Rocket,
    status: Check,
    inspect: Search,
    review: ShieldCheck,
  };
  const Icon = icons[type] || Sparkles;
  const isDone = text?.startsWith("✓");

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-2.5"
    >
      <div
        className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg"
        style={{
          background: isDone ? "rgba(var(--hudby-success-rgb),0.1)" : "rgba(var(--hudby-accent-rgb),0.08)",
        }}
      >
        {isDone ? (
          <Check size={12} style={{ color: "rgb(var(--hudby-success-rgb))" }} />
        ) : (
          <Icon size={12} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
        )}
      </div>
      <span className={`text-[12.5px] ${isDone ? "hudby-text" : "hudby-muted"}`}>
        {text}
      </span>
    </motion.div>
  );
}