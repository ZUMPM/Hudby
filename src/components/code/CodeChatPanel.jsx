import { useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUp, Square, Rocket, MessageSquare } from "lucide-react";
import CodeSuggestions from "./CodeSuggestions";
import CodePermissionPopup from "./CodePermissionPopup";
import CodeContinueButton from "./CodeContinueButton";
import HudbyLogo from "@/components/hudby/HudbyLogo";
import AnimatedPageTitle from "@/components/hudby/AnimatedPageTitle";
import BotPicker from "@/components/hudby/BotPicker";
import LinkPicker from "@/components/hudby/LinkPicker";
import VoiceButton from "@/components/hudby/VoiceButton";
import RoutingTierControl from "@/components/hudby/RoutingTierControl";
import { useChatPalette } from "./codePalette";
import ErrorGuideCard from "@/components/hudby/ErrorGuideCard";
import ConnectorText from "@/components/hudby/ConnectorText";
import LatticeLoader from "@/components/hudby/LatticeLoader";
import { useT } from "@/lib/i18n";
import { useTypingPlaceholder } from "@/hooks/use-typing-placeholder";
import CodeModeChat from "./CodeModeChat";
import { isLocalWorkspaceProject } from "@/lib/codeProjectWorkspace";

function canRetryCodeError(message, project) {
  const text = String(message || "");
  const isBuildFailure = /(?:build failed|build error|deployment failed|skipped the build)/i.test(text);
  const isResumableLocalFailure =
    isLocalWorkspaceProject(project) &&
    Boolean(project?.current_task_id) &&
    /(?:AI service is busy|AI provider 502|OpenRouter returned no usable completion|browser preview failed|browser build failed)/i.test(text);
  return isBuildFailure || isResumableLocalFailure;
}

export default function CodeChatPanel({
  messages, input, setInput, onSubmit, onStop, busy, costTier = "high", onCostTierChange,
  projects, activeProject, onSelectProject, onNewProject, loadingProjects,
  connections, selectedHosting, permissionRequest, onApprovePermission, onDenyPermission, onAlwaysAllowPermission, onContinue, onRetry,
  botContext, onSelectBot, onClearBot, onEnabledUrlsChange, onSourceContextChange, sourceSelection, onSourceSelectionChange,
  builderMode = "build", onBuilderModeChange, codeMode = false,
  activeConnectors, onToggleConnector,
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

  const githubConnected = !!connections?.github;
  const hostingConnected = !!connections?.[selectedHosting];
  const canBuild = !activeProject || isLocalWorkspaceProject(activeProject) || (githubConnected && hostingConnected);
  const isPlan = builderMode === "plan";
  const canSubmit = isPlan || canBuild;

  useEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, busy]);

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
      textareaRef.current.style.height = Math.min(textareaRef.current.scrollHeight, 200) + "px";
    }
  }, [input]);

  const handleKey = (event) => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      if (!busy && input.trim() && canSubmit) onSubmit();
    }
  };

  const handlePick = (prompt) => {
    if (!canSubmit) return;
    setInput(prompt);
    setTimeout(() => textareaRef.current?.focus(), 0);
  };

  // Keep the established Code-mode generation flow behind the shared chat surface.
  // Both project types now mount CodeChatPanel; this adapter preserves the existing
  // connector, retry, prompt, and model-routing behaviour without a mode switcher.
  if (codeMode) {
    return (
      <CodeModeChat
        messages={messages}
        input={input}
        setInput={setInput}
        onSubmit={onSubmit}
        onStop={onStop}
        onRetry={onRetry}
        busy={busy}
        activeConnectors={activeConnectors}
        onToggleConnector={onToggleConnector}
        botContext={botContext}
        onSelectBot={onSelectBot}
        onClearBot={onClearBot}
        onEnabledUrlsChange={onEnabledUrlsChange}
        onSourceContextChange={onSourceContextChange}
        sourceSelection={sourceSelection}
        onSourceSelectionChange={onSourceSelectionChange}
        costTier={costTier}
        onCostTierChange={onCostTierChange}
      />
    );
  }

  return (
    <div className="hudby-code-chat-panel hudby-border flex h-full flex-col border-r">
      <div ref={scrollRef} className="hudby-scroll flex-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-2 text-center">
            <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
              <HudbyLogo size={48} glow />
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.18 }} className="relative z-20 w-full overflow-visible">
              <AnimatedPageTitle
                as="p"
                text={isPlan ? "Plan first, build when you're ready" : canBuild ? t("code.welcomeHudby") : t("code.completeSetup")}
                fontSize={12}
                introDuration={0.9}
                className="mt-4 text-[12px] font-light tracking-[0.02em] hudby-muted"
              />
            </motion.div>
            <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.24, duration: 0.45 }} className="relative z-20 w-full overflow-visible">
              <AnimatedPageTitle
                as="h2"
                text={isPlan ? "Let's figure it out" : canBuild ? t("code.whatToBuild") : t("code.toStartBuilding")}
                fontSize={20}
                className="mt-1.5 text-center text-[20px] font-semibold tracking-tight hudby-text-bright"
              />
            </motion.div>
            {isPlan ? (
              <p className="hudby-muted mt-2 max-w-[280px] text-[12px] leading-relaxed">Discuss features, structure, design and technical decisions. Plan mode never edits files or deploys.</p>
            ) : canBuild ? (
              <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.32 }} className="mt-6 w-full max-w-[300px]">
                <CodeSuggestions onPick={handlePick} />
              </motion.div>
            ) : (
              <p className="hudby-muted mt-2 max-w-[280px] text-[12px] leading-relaxed">Connect GitHub and a hosting provider to build and publish your app. You can still plan with Hudby first.</p>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <AnimatePresence>
              {messages.map((m, i) => {
                if (m.role === "progress") {
                  if (i > 0 && messages[i - 1]?.role === "progress") return null;
                  let end = i;
                  while (end + 1 < messages.length && messages[end + 1]?.role === "progress") end += 1;
                  return <CodeProgressTrace key={`activity-${i}`} messages={messages.slice(i, end + 1)} busy={busy} failed={messages[end + 1]?.role === "error"} />;
                }
                return <Message key={i} message={m} onRetry={!busy && activeProject && i === messages.length - 1 ? (m.role === "error" && canRetryCodeError(m.text, activeProject) ? onRetry : undefined) : undefined} />;
              })}
            </AnimatePresence>
            {busy && messages[messages.length - 1]?.role !== "progress" && (
              <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="flex justify-start py-1">
                <LatticeLoader status="working" label={isPlan ? "Thinking" : "Working"} pattern="sweep" grid={4} cellSize={3} fontSize={14} step={75} gap={1} glowColor="#220e43" />
              </motion.div>
            )}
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

      <div className="px-3 py-3">
        <div className={`rounded-2xl transition-all duration-300 hudby-liquid-border ${input && canSubmit ? "is-lit" : ""}`} style={{
          background: C.surface,
          backdropFilter: "blur(24px) saturate(150%)",
          WebkitBackdropFilter: "blur(24px) saturate(150%)",
          border: `1px solid ${input && canSubmit ? "transparent" : C.border}`,
          boxShadow: input && canSubmit ? C.shadowLit : C.shadowRest,
        }}>
          <div className="flex items-center justify-between gap-3 px-3 pt-3 pb-2">
            <div className="hudby-surface-2 hudby-border flex items-center gap-0.5 rounded-xl border p-0.5" role="group" aria-label="App Builder mode">
              <button type="button" onClick={() => onBuilderModeChange?.("build")} disabled={busy} aria-pressed={!isPlan} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition-all ${!isPlan ? "hudby-text-bright shadow-sm" : "hudby-muted hover:hudby-text"}`} style={!isPlan ? { background: "rgba(var(--hudby-accent-rgb),0.14)" } : undefined}>
                <Rocket size={12} /> Build
              </button>
              <button type="button" onClick={() => onBuilderModeChange?.("plan")} disabled={busy} aria-pressed={isPlan} className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[11.5px] font-semibold transition-all ${isPlan ? "hudby-text-bright shadow-sm" : "hudby-muted hover:hudby-text"}`} style={isPlan ? { background: "rgba(var(--hudby-accent-rgb),0.14)" } : undefined}>
                <MessageSquare size={12} /> Plan
              </button>
            </div>
            <span className="hudby-muted text-[10px]">{isPlan ? "Chat only · no file changes" : "Build · run · publish when ready"}</span>
          </div>

          <div className="relative z-10 flex items-start gap-2 px-3 pt-1 pb-1">
            <textarea
              ref={textareaRef}
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={handleKey}
              placeholder={isPlan ? "Talk through your idea…" : canBuild ? typingPlaceholder : t("code.connectToStart")}
              rows={3}
              disabled={busy || (!canBuild && !isPlan)}
              aria-label={isPlan ? "Plan your application" : "Describe the application to build"}
              className="min-w-0 flex-1 resize-none bg-transparent py-1 text-[13.5px] leading-relaxed outline-none placeholder:opacity-50 disabled:opacity-50 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
              style={{ maxHeight: "200px", color: C.text, caretColor: C.text, backgroundColor: "transparent" }}
            />
            {busy ? (
              <button onClick={onStop} className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors" style={{ background: "rgba(var(--hudby-danger-rgb),0.1)", color: "rgb(var(--hudby-danger-rgb))" }}>
                <Square size={14} fill="currentColor" />
              </button>
            ) : (
              <button onClick={onSubmit} disabled={!input.trim() || !canSubmit} className="hudby-glass-btn group mt-0.5 h-8 w-8 shrink-0 p-0 disabled:opacity-40">
                <ArrowUp size={15} strokeWidth={2.4} className="transition-transform duration-300 ease-out group-hover:rotate-90" />
              </button>
            )}
          </div>
          <div className="relative z-10 flex items-center justify-between gap-2 px-3 pb-2 pt-1">
            <div className="flex items-center gap-1">
              <BotPicker botContext={botContext} onSelect={onSelectBot} onClear={onClearBot} />
              <LinkPicker onEnabledUrlsChange={onEnabledUrlsChange} onSourceContextChange={onSourceContextChange} selection={sourceSelection} onSelectionChange={onSourceSelectionChange} />
            </div>
            <div className="flex items-center gap-2">
              <VoiceButton value={input} onChange={setInput} />
              <RoutingTierControl modelId="openrouter/pareto-code" value={costTier} onChange={onCostTierChange} disabled={busy} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function CodeProgressTrace({ messages = [], busy = false, failed = false }) {
  const steps = messages
    .map((message) => String(message?.text || "").trim())
    .filter(Boolean)
    .slice(-6);
  const latest = steps[steps.length - 1] || "Working…";
  const label = latest.replace(/^✓\s*/, "").trim() || "Activity complete";
  const status = busy ? "working" : failed ? "error" : "done";
  return (
    <motion.div initial={{ opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} className="flex flex-col items-start gap-2">
      <LatticeLoader status={status} label={label} doneLabel="Completed" errorLabel="Needs attention" pattern="sweep" grid={4} cellSize={3} fontSize={14} step={75} gap={1} glowColor="#220e43" />
      <div className="ml-1 flex w-full flex-col gap-1 border-l border-white/10 pl-3">
        {steps.map((step, index) => {
          const complete = /^✓/.test(step);
          const detail = step.replace(/^✓\s*/, "").trim();
          return (
            <div key={index} className="flex min-w-0 items-start gap-2 text-[10.5px] leading-relaxed">
              <span className={complete ? "mt-1.5 h-1 w-1 shrink-0 rounded-full bg-emerald-400" : "mt-1.5 h-1 w-1 shrink-0 rounded-full bg-violet-400/70"} />
              <span className="min-w-0 break-words hudby-muted">{detail}</span>
            </div>
          );
        })}
      </div>
    </motion.div>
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

  // Progress items are rendered in the activity trace above; keep any standalone
  // event readable without introducing a second animated status treatment.
  const isDone = text?.startsWith("✓");
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center"
    >
      <span className="hudby-muted text-[11px] leading-relaxed">{isDone ? text : text || "Working…"}</span>
    </motion.div>
  );
}