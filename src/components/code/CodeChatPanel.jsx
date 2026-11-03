import { useRef, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUp, Square, Check, FileCode, GitBranch, Rocket, Sparkles, Search, ShieldCheck } from "lucide-react";
import { base44 } from "@/api/base44Client";
import CodeSuggestions from "./CodeSuggestions";
import CodePermissionPopup from "./CodePermissionPopup";
import CodeContinueButton from "./CodeContinueButton";
import CodeModelPicker from "./CodeModelPicker";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import ConnectorPicker from "@/components/hudby/ConnectorPicker";
import ConnectorMentionDropdown from "@/components/hudby/ConnectorMentionDropdown";
import BotPicker from "@/components/hudby/BotPicker";
import LinkPicker from "@/components/hudby/LinkPicker";
import ConnectorTokenTextarea from "@/components/hudby/ConnectorTokenTextarea";
import VoiceButton from "@/components/hudby/VoiceButton";
import { useChatPalette } from "./codePalette";
import ErrorGuideCard from "@/components/hudby/ErrorGuideCard";
import ConnectorText from "@/components/hudby/ConnectorText";
import { useT } from "@/lib/i18n";
import { useTypingPlaceholder } from "@/hooks/use-typing-placeholder";

export default function CodeChatPanel({
  messages, input, setInput, onSubmit, onStop, busy, model, setModel,
  projects, activeProject, onSelectProject, onNewProject, loadingProjects,
  connections, selectedHosting, permissionRequest, onApprovePermission, onDenyPermission, onAlwaysAllowPermission, onContinue, onRetry,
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
                <Message key={i} message={m} onRetry={!busy && activeProject && i === messages.length - 1 ? (m.role === "error" && /(?:build failed|build error|deployment failed|skipped the build)/i.test(m.text || "") ? onRetry : m.role === "progress" ? onContinue : undefined) : undefined} />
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
                onAlwaysAllow={() => onAlwaysAllowPermission()}
              />
            )}
          </div>
        )}
      </div>

      {/* Input — matches the home chat composer palette */}
      <div className="px-3 py-3">
        <div
          className={`rounded-2xl transition-all duration-300 hudby-liquid-border ${input && canBuild ? "is-lit" : ""}`}
          style={{
            background: "rgba(var(--hudby-surface-rgb) / 0.55)",
            backdropFilter: "blur(24px) saturate(150%)",
            WebkitBackdropFilter: "blur(24px) saturate(150%)",
            border: `1px solid ${input && canBuild ? "transparent" : "rgb(var(--hudby-border-rgb) / 0.3)"}`,
            boxShadow: input && canBuild ? "0 4px 12px -4px rgba(0,0,0,0.35)" : "none",
          }}
        >
          <div className="relative z-10 flex items-start gap-2 px-3 pt-2.5 pb-1">
            <ConnectorTokenTextarea
              ref={textareaRef}
              value={input}
              onChange={(e) => { setInput(e.target.value); detectMention(e.target.value, e.target.selectionStart); }}
              onKeyDown={handleKey}
              onBlur={() => setTimeout(() => setMention(null), 150)}
              placeholder={canBuild ? typingPlaceholder : t("code.connectToStart")}
              rows={3}
              disabled={busy || !canBuild}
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
              <button
                onClick={onStop}
                className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors"
                style={{ background: "rgba(var(--hudby-danger-rgb),0.1)", color: "rgb(var(--hudby-danger-rgb))" }}
              >
                <Square size={14} fill="currentColor" />
              </button>
            ) : (
              <button onClick={onSubmit} disabled={!input.trim() || !canBuild} className="hudby-glass-btn group mt-0.5 h-8 w-8 shrink-0 p-0">
                <ArrowUp size={15} strokeWidth={2.4} className="transition-transform duration-300 ease-out group-hover:rotate-90" />
              </button>
            )}
          </div>
          <div className="relative z-10 flex items-center justify-between gap-2 px-3 pb-2 pt-1">
            <div className="flex items-center gap-1">
              <ConnectorPicker activeConnectors={activeConnectors} onToggle={onToggleConnector} />
              <BotPicker botContext={botContext} onSelect={onSelectBot} onClear={onClearBot} />
              <LinkPicker onEnabledUrlsChange={onEnabledUrlsChange} />
            </div>
            <div className="flex items-center gap-2">
              <VoiceButton value={input} onChange={setInput} />
              <CodeModelPicker value={model} onChange={setModel} disabled={busy} />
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
          <ConnectorText text={text} />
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