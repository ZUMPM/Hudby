import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import { useState } from "react";
import { Check, Copy, ChevronDown, Code2 } from "lucide-react";
import HudbyLogo from "./HudbyLogo";
import BotAvatar from "@/components/bots/BotAvatar";
import ConnectorText from "./ConnectorText";

function CodePanel({ children }) {
  const [copied, setCopied] = useState(false);
  const codeNode = Array.isArray(children) ? children[0] : children;
  const code = String(codeNode?.props?.children ?? "");
  const className = codeNode?.props?.className || "";
  const language = className.match(/language-([\w-]+)/)?.[1] || "code";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code.replace(/\n$/, ""));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch { /* Clipboard may be unavailable in embedded contexts. */ }
  };
  return (
    <div className="hudby-code-panel group/code my-3 overflow-hidden rounded-xl border hudby-border">
      <div className="flex items-center justify-between border-b px-3 py-2 hudby-border hudby-surface-2">
        <div className="flex items-center gap-2">
          <Code2 size={12} className="hudby-muted" />
          <span className="hudby-muted hudby-mono text-[10px] uppercase tracking-[0.08em]">{language}</span>
        </div>
        <button type="button" onClick={copy} className="hudby-muted hover:hudby-text flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] transition-colors hover:bg-[rgb(var(--hudby-surface-3-rgb))]">
          {copied ? <Check size={11} /> : <Copy size={11} />}
          {copied ? "Copied" : "Copy code"}
        </button>
      </div>
      <pre className="hudby-scroll max-w-full overflow-x-auto px-4 py-3 text-[12px] leading-[1.7]"><code className={`hudby-mono ${className}`}>{code}</code></pre>
    </div>
  );
}

export default function ChatMessage({ role, text, botImage, botName }) {
  const isUser = role === "user";
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={`flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}
    >
      <div className="mt-0.5 shrink-0">
        {isUser ? (
          <div className="flex h-8 w-8 items-center justify-center rounded-full text-[12px] font-semibold text-white" style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>U</div>
        ) : botImage ? (
          <BotAvatar image_url={botImage} name={botName} size={32} />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full hudby-surface hudby-hairline"><HudbyLogo size={18} /></div>
        )}
      </div>
      <div
        className={`min-w-0 max-w-[86%] overflow-hidden rounded-2xl text-[14px] leading-[1.75] hudby-text ${isUser ? "px-4 py-3" : "min-w-0 flex-1 py-1"}`}
        style={isUser ? { background: "linear-gradient(135deg, rgba(139,92,246,0.14), rgba(109,40,217,0.06))", boxShadow: "inset 0 0 0 1px rgba(139,92,246,0.18)" } : undefined}
      >
        {isUser ? (
          <p className="whitespace-pre-wrap"><ConnectorText text={text} /></p>
        ) : (
          <div className="prose prose-sm dark:prose-invert max-w-none break-words prose-p:my-2 prose-headings:font-semibold prose-headings:tracking-tight prose-pre:my-0 prose-pre:bg-transparent prose-pre:p-0 prose-code:before:hidden prose-code:after:hidden prose-code:rounded prose-code:bg-[rgba(var(--hudby-accent-rgb),0.1)] prose-code:px-1 prose-code:py-0.5 prose-code:text-[12px] prose-a:text-[rgb(var(--hudby-accent-bright-rgb))] prose-a:underline-offset-4">
            <ReactMarkdown components={{ pre: ({ children }) => <CodePanel>{children}</CodePanel> }}>{text}</ReactMarkdown>
          </div>
        )}
      </div>
    </motion.div>
  );
}

export function ThinkingIndicator({ botImage, botName }) {
  return (
    <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="flex gap-3">
      <div className="mt-0.5 shrink-0">
        {botImage ? <BotAvatar image_url={botImage} name={botName} size={32} /> : <div className="flex h-8 w-8 items-center justify-center rounded-full hudby-surface hudby-hairline"><HudbyLogo size={18} animated /></div>}
      </div>
      <div className="assistant-thinking flex min-h-9 items-center gap-2 rounded-xl border px-3.5 py-2 hudby-border hudby-surface-2">
        <span className="thinking-orbit"><span /></span>
        <span className="hudby-text text-[11.5px] font-medium">Thinking</span>
        <span className="hudby-muted text-[10.5px]">Working through your request</span>
        <span className="ml-1 flex items-center gap-1">
          {[0, 1, 2].map((i) => <motion.span key={i} className="h-1 w-1 rounded-full" style={{ background: "rgb(var(--hudby-accent-bright-rgb))" }} animate={{ opacity: [0.25, 1, 0.25] }} transition={{ duration: 1.1, repeat: Infinity, delay: i * 0.18 }} />)}
        </span>
      </div>
    </motion.div>
  );
}
