import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import { ArrowUp, Square, Check, FileCode, GitBranch, Rocket, Sparkles, AlertCircle, Lock } from "lucide-react";
import CodeProjectList from "./CodeProjectList";
import CodeSuggestions from "./CodeSuggestions";

export default function CodeChatPanel({
  messages, input, setInput, onSubmit, onStop, busy,
  projects, activeProject, onSelectProject, onNewProject, loadingProjects,
  connections,
}) {
  const scrollRef = useRef(null);
  const textareaRef = useRef(null);

  const githubConnected = !!connections?.github;
  const hostingConnected = !!connections?.netlify || !!connections?.aws;
  const canBuild = githubConnected && hostingConnected;

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
    }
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
      {/* Project list */}
      <div className="hudby-border border-b">
        <CodeProjectList
          projects={projects}
          activeId={activeProject?.id}
          onSelect={onSelectProject}
          onNew={onNewProject}
          loading={loadingProjects}
        />
      </div>

      {/* Messages */}
      <div ref={scrollRef} className="hudby-scroll flex-1 overflow-y-auto px-4 py-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center text-center">
            <motion.div
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.5 }}
              className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl"
              style={{
                background: "linear-gradient(135deg, rgba(139,92,246,0.15), rgba(109,40,217,0.08))",
                boxShadow: "0 0 30px rgba(139,92,246,0.1)",
              }}
            >
              <Sparkles size={26} style={{ color: "rgb(var(--hudby-accent-rgb))" }} />
            </motion.div>
            <h3 className="hudby-text-bright text-[16px] font-semibold tracking-tight">
              {canBuild ? "Build something" : "Complete setup first"}
            </h3>
            <p className="hudby-muted mt-1.5 max-w-[260px] text-[13px] leading-relaxed">
              {canBuild
                ? "Describe a website or app and Echo AI will build, commit, and deploy it for you."
                : "Connect GitHub and a hosting provider to start building apps."}
            </p>
            {canBuild ? (
              <div className="mt-5 w-full max-w-[280px]">
                <CodeSuggestions onPick={handlePick} />
              </div>
            ) : (
              <Link
                to="/connectors"
                className="mt-5 inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-[13px] font-semibold text-white transition-opacity hover:opacity-90"
                style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
              >
                Connect services
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <AnimatePresence>
              {messages.map((m, i) => (
                <Message key={i} message={m} />
              ))}
            </AnimatePresence>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="hudby-border border-t px-3 py-3">
        {!canBuild && (
          <div
            className="mb-2 flex items-center gap-2 rounded-lg px-3 py-2"
            style={{ background: "rgba(var(--hudby-warning-rgb),0.06)", border: "1px solid rgba(var(--hudby-warning-rgb),0.2)" }}
          >
            <Lock size={12} style={{ color: "rgb(var(--hudby-warning-rgb))" }} className="shrink-0" />
            <span className="text-[11.5px] font-medium" style={{ color: "rgb(var(--hudby-warning-rgb))" }}>
              Connect GitHub and hosting to start building
            </span>
            <Link to="/connectors" className="ml-auto text-[11.5px] font-semibold" style={{ color: "rgb(var(--hudby-accent-rgb))" }}>
              Connect →
            </Link>
          </div>
        )}
        <div
          className="hudby-surface flex items-end gap-2 rounded-xl border p-2 transition-all"
          style={{
            borderColor: !canBuild
              ? "rgba(var(--hudby-border-rgb),0.4)"
              : input
              ? "rgba(var(--hudby-accent-rgb),0.3)"
              : "rgba(var(--hudby-border-rgb),0.6)",
          }}
        >
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKey}
            placeholder={canBuild ? "Describe what you want to build..." : "Connect services to start building..."}
            rows={1}
            disabled={busy || !canBuild}
            className="hudby-text hudby-scroll flex-1 resize-none bg-transparent py-1.5 text-[13.5px] outline-none placeholder:hudby-muted disabled:opacity-50"
            style={{ maxHeight: "120px" }}
          />
          {busy ? (
            <button
              onClick={onStop}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors"
              style={{ background: "rgba(var(--hudby-danger-rgb),0.1)", color: "rgb(var(--hudby-danger-rgb))" }}
            >
              <Square size={14} fill="currentColor" />
            </button>
          ) : (
            <button
              onClick={onSubmit}
              disabled={!input.trim() || !canBuild}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white transition-opacity disabled:opacity-30"
              style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}
            >
              <ArrowUp size={15} />
            </button>
          )}
        </div>
        <p className="hudby-muted mt-1.5 px-1 text-[10.5px]">
          Echo AI builds real apps in your GitHub, deployed to your hosting provider.
        </p>
      </div>
    </div>
  );
}

function Message({ message }) {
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
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex justify-start"
      >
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

  // Progress message
  const icons = {
    plan: Sparkles,
    repo: GitBranch,
    file: FileCode,
    deploy: Rocket,
    status: Check,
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