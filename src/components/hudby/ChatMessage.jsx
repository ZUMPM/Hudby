import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import { useState } from "react";
import StructuredResponseBlock from "./StructuredResponseBlocks";
import { Check, Copy, ChevronDown, Code2, FileText, Link as LinkIcon } from "lucide-react";
import HudbyLogo from "./HudbyLogo";
import BotAvatar from "@/components/bots/BotAvatar";
import ConnectorText from "./ConnectorText";

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function CodePanel({ children }) {
  const [copied, setCopied] = useState(false);
  const codeNode = Array.isArray(children) ? children[0] : children;
  const code = String(codeNode?.props?.children ?? "");
  const className = codeNode?.props?.className || "";
  const language = className.match(/language-([\w-]+)/)?.[1] || "code";
  const lines = code.replace(/\n$/, "").split("\n");
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code.replace(/\n$/, ""));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch { /* Clipboard may be unavailable in embedded contexts. */ }
  };
  return (
    <div className="hudby-code-panel group/code my-3 overflow-hidden rounded-xl border hudby-border">
      <div className="hudby-code-header flex items-center justify-between border-b px-3.5 py-2.5 hudby-border hudby-surface-2">
        <div className="flex min-w-0 items-center gap-2">
          <Code2 size={12} className="hudby-muted shrink-0" />
          <span className="hudby-code-language hudby-mono truncate text-[10px] uppercase tracking-[0.08em]">{language}</span>
          <span className="hudby-code-line-count hudby-muted text-[9px]">{lines.length} lines</span>
        </div>
        <button type="button" onClick={copy} className="hudby-code-copy hudby-muted hover:hudby-text flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1 text-[10px] transition-colors">
          {copied ? <Check size={11} /> : <Copy size={11} />}
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <pre className="hudby-code-pre hudby-scroll max-w-full overflow-x-auto px-0 py-3 text-[12px] leading-[1.75]"><code className={`hudby-mono ${className}`}>{lines.map((line, index) => (
        <span className="hudby-code-line" key={index}>
          <span className="hudby-code-line-number" aria-hidden="true">{index + 1}</span>
          <span className="hudby-code-line-content">{line || " "}</span>
        </span>
      ))}</code></pre>
    </div>
  );
}

export default function ChatMessage({ role, text, attachments = [], sources = [], botImage, botName, onQuote, onAction }) {
  const [selectedQuote, setSelectedQuote] = useState("");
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
        className={`min-w-0 max-w-[86%] overflow-hidden rounded-2xl text-[14px] leading-[1.75] hudby-text ${isUser ? "px-4 py-3" : "assistant-message-bubble min-w-0 flex-1 border px-4 py-3"}`}
        style={isUser ? { background: "linear-gradient(135deg, rgba(139,92,246,0.14), rgba(109,40,217,0.06))", boxShadow: "inset 0 0 0 1px rgba(139,92,246,0.18)" } : { background: "rgb(var(--hudby-surface-rgb))", borderColor: "rgb(var(--hudby-border-rgb))", boxShadow: "inset 0 1px 0 rgb(255 255 255 / .025), 0 8px 24px -22px rgba(0,0,0,.65)" }}
      >
        {isUser ? (
          <>
            {sources.length > 0 && (
              <div className="mb-2 flex flex-wrap gap-1.5" aria-label="Sources attached to this message">
                {sources.map((source) => {
                  const SourceIcon = source.source_type === "link" ? LinkIcon : source.source_type === "code" ? Code2 : FileText;
                  const chip = (
                    <span className="inline-flex max-w-[220px] items-center gap-1.5 rounded-md border px-2 py-1 text-[10px] hudby-border hudby-surface-2">
                      <SourceIcon size={11} className="shrink-0 hudby-muted" />
                      <span className="truncate">{source.title || "Source"}</span>
                    </span>
                  );
                  return source.source_url && source.source_type === "link"
                    ? <a key={source.id || source.title} href={source.source_url} target="_blank" rel="noreferrer" title={source.detail || source.source_url}>{chip}</a>
                    : <span key={source.id || source.title} title={source.detail || source.title}>{chip}</span>;
                })}
              </div>
            )}
            <p className="whitespace-pre-wrap"><ConnectorText text={text} /></p>
          </>
        ) : (
          <>
          <div className="hudby-markdown prose prose-sm dark:prose-invert max-w-none break-words prose-p:my-2 prose-headings:font-semibold prose-headings:tracking-tight prose-pre:my-0 prose-pre:bg-transparent prose-pre:p-0 prose-code:before:hidden prose-code:after:hidden prose-code:rounded prose-code:bg-[rgba(var(--hudby-accent-rgb),0.1)] prose-code:px-1 prose-code:py-0.5 prose-code:text-[12px] prose-a:text-[rgb(var(--hudby-accent-bright-rgb))] prose-a:underline-offset-4"
            onMouseUp={() => { const selection = window.getSelection()?.toString().trim(); setSelectedQuote(selection || ""); }}>
            <ReactMarkdown components={{ pre: ({ children }) => {
              const codeNode = Array.isArray(children) ? children[0] : children;
              const className = codeNode?.props?.className || "";
              const language = className.match(/language-([\\w-]+)/)?.[1] || "";
              const raw = String(codeNode?.props?.children ?? "").trim();
              if (language.startsWith("hudby-")) {
                try {
                  const payload = JSON.parse(raw);
                  return <StructuredResponseBlock type={language.slice(6)} payload={payload} onAction={onAction} />;
                } catch {
                  // Invalid or incomplete structured output stays visible as an ordinary code block.
                }
              }
              return <CodePanel>{children}</CodePanel>;
            } }}>{text}</ReactMarkdown>
          </div>
          {selectedQuote && <button type="button" onClick={() => { onQuote?.(selectedQuote); setSelectedQuote(""); window.getSelection()?.removeAllRanges(); }} className="hudby-quote-action"><span>“</span> Quote selected text</button>}
          </>
        )}
        {attachments.length > 0 && <div className={`mt-2 flex flex-wrap gap-2 ${isUser ? "justify-end" : ""}`}>
          {attachments.map((attachment) => (
            <a key={attachment.path || attachment.id || attachment.name} href={attachment.preview_url || undefined} target={attachment.preview_url ? "_blank" : undefined} rel="noreferrer" className="hudby-message-attachment">
              {attachment.type?.startsWith("image/") && attachment.preview_url ? <img src={attachment.preview_url} alt={attachment.name} /> : <span className="hudby-message-attachment-icon"><Code2 size={14} /></span>}
              <span className="min-w-0"><span className="block truncate">{attachment.name}</span><span className="hudby-muted block text-[9px]">{formatBytes(attachment.size)}</span></span>
            </a>
          ))}
        </div>}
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
      <div className="assistant-thinking min-w-0 flex-1 rounded-xl border px-3.5 py-3 hudby-border hudby-surface-2">
        <div className="flex items-center gap-2.5">
          <span className="thinking-orbit"><span /></span>
          <span className="hudby-text text-[11.5px] font-semibold">Hudby is working on your response</span>
          <span className="hudby-muted ml-auto text-[9.5px]">In progress</span>
        </div>
        <div className="mt-3 flex items-center gap-2.5">
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={{ background: "rgb(var(--hudby-success-rgb) / .10)", color: "rgb(var(--hudby-success-rgb))" }}>
            <Check size={11} />
          </span>
          <span className="hudby-muted text-[10.5px]">Request sent</span>
          <span className="h-px min-w-4 flex-1" style={{ background: "rgb(var(--hudby-border-rgb))" }} />
          <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border" style={{ borderColor: "rgb(var(--hudby-accent-rgb) / .45)", color: "rgb(var(--hudby-accent-bright-rgb))" }}>
            <span className="h-1.5 w-1.5 animate-pulse rounded-full" style={{ background: "currentColor" }} />
          </span>
          <span className="hudby-text text-[10.5px]">Waiting for response</span>
        </div>
        <div className="mt-2.5 h-1 overflow-hidden rounded-full" style={{ background: "rgb(var(--hudby-border-rgb) / .6)" }}>
          <motion.div className="h-full w-1/3 rounded-full" style={{ background: "linear-gradient(90deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-bright-rgb)))" }} animate={{ x: ["-100%", "300%"] }} transition={{ duration: 1.8, ease: "easeInOut", repeat: Infinity }} />
        </div>
      </div>
    </motion.div>
  );
}
