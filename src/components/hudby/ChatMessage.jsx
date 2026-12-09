import { motion } from "framer-motion";
import ReactMarkdown from "react-markdown";
import { useState, useRef, useEffect, useId, memo } from "react";
import { useTheme } from "./ThemeProvider";
import { createPortal } from "react-dom";
import StructuredResponseBlock from "./StructuredResponseBlocks";
import { Check, ChevronDown, Code2, FileText, Link as LinkIcon, Download, ExternalLink } from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import HudbyLogo from "./HudbyLogo";
import BotAvatar from "@/components/bots/BotAvatar";
import ConnectorText from "./ConnectorText";
import LatticeLoader from "./LatticeLoader";
import { ResponseCodeBlockFromMarkdown } from "@/components/hudby/ResponseCodeBlock";
import SourcesTrace, { splitSourcesSection } from "@/components/hudby/SourcesTrace";
import { extractMarkdownText, resolveStructuredResponse } from "@/lib/hudbyResponseFormat";
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/components/ui/hover-card";
import "@/components/hudby/SourcesTrace.css";

let activeQuoteOwner = null;
const EMPTY_ARRAY = [];

function formatBytes(bytes = 0) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function InlineCitation({ href, title, onOpenLink }) {
  let hostname = href;
  try { hostname = new URL(href).hostname.replace(/^www\\./, ""); } catch {}
  return (
    <HoverCard openDelay={120} closeDelay={100}>
      <HoverCardTrigger asChild>
        <button
          type="button"
          onClick={() => onOpenLink?.(href, title || hostname)}
          className="hudby-inline-citation inline-flex translate-y-[-1px] items-center rounded-md border px-1.5 py-0.5 align-middle text-[10px] font-medium hudby-border hudby-surface-2 hudby-muted transition-colors hover:hudby-text"
          aria-label={`Citation: ${hostname}`}
        >
          {hostname}
        </button>
      </HoverCardTrigger>
      <HoverCardContent className="hudby-surface hudby-border flex w-64 flex-col gap-1.5 p-3">
        <div className="hudby-text text-xs font-semibold">{title || hostname}</div>
        <div className="hudby-muted break-all text-[10px]">{href}</div>
        <button type="button" onClick={() => onOpenLink?.(href, title || hostname)} className="inline-flex items-center gap-1.5 self-start text-[10px] font-medium text-violet-300 hover:text-violet-200">
          Open source <ExternalLink size={10} />
        </button>
      </HoverCardContent>
    </HoverCard>
  );
}

function ToolSuggestionCard({ suggestions = [], enabledTools = {}, onEnableTool }) {
  const tools = suggestions.filter((tool) => ["web_search", "image_generation"].includes(tool?.id));
  if (!tools.length) return null;
  return (
    <section className="mt-3 rounded-xl border border-violet-400/20 bg-violet-500/[.045] px-3 py-2.5">
      <div className="mb-2 text-[10px] font-semibold text-violet-300">Optional tools</div>
      <div className="flex flex-wrap items-center gap-2">
        {tools.map((tool) => {
          const enabled = Boolean(enabledTools[tool.id]);
          const label = tool.id === "web_search" ? "Web search" : "Image generation";
          return (
            <button key={tool.id} type="button" disabled={enabled} onClick={() => onEnableTool?.(tool.id)} className="inline-flex items-center gap-1.5 rounded-lg border border-violet-400/25 px-2.5 py-1.5 text-[10px] font-semibold text-violet-300 transition-colors hover:bg-violet-500/[.12] disabled:cursor-default disabled:opacity-70">
              {enabled ? <Check size={11} /> : <ExternalLink size={10} />}
              {enabled ? `${label} enabled` : `Turn on ${label}`}
            </button>
          );
        })}
      </div>
      <p className="hudby-muted mt-2 text-[9.5px] leading-relaxed">
        {tools.every((tool) => enabledTools[tool.id]) ? "Enabled in the composer. Send your request again to use it." : "Turn on the tool in your composer, then send your request again."}
      </p>
    </section>
  );
}

function CodePanel({ children }) {
  return <ResponseCodeBlockFromMarkdown>{children}</ResponseCodeBlockFromMarkdown>;
}

function formatImageTimeRemaining(expiresAt, now) {
  if (!expiresAt) return "";
  const remaining = Date.parse(expiresAt) - now;
  if (remaining <= 0) return "Expired";
  const hours = Math.floor(remaining / 3600000);
  const minutes = Math.floor((remaining % 3600000) / 60000);
  return hours > 0 ? `${hours}h ${minutes}m remaining` : `${Math.max(1, minutes)}m remaining`;
}

function ChatMessage({ role, text, attachments = EMPTY_ARRAY, sources = EMPTY_ARRAY, structuredBlocks = EMPTY_ARRAY, toolSuggestions = EMPTY_ARRAY, enabledTools = {}, onEnableTool = undefined, botImage = undefined, botName = undefined, modelImage = undefined, userImage = undefined, onQuote = undefined, onAction = undefined, isStreaming = false, status = undefined, thinkingStatus = undefined, thinkingElapsed = undefined }) {
  const { theme } = useTheme();
  const [selectedQuote, setSelectedQuote] = useState("");
  const [quotePosition, setQuotePosition] = useState(null);
  const [pendingExternalLink, setPendingExternalLink] = useState(null);
  const [imageClockNow, setImageClockNow] = useState(Date.now());
  useEffect(() => {
    if (!attachments.some((attachment) => attachment.generated && attachment.expires_at)) return;
    const timer = window.setInterval(() => setImageClockNow(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, [attachments]);
  const markdownRef = useRef(null);

  const requestExternalLink = (url, label = "") => {
    try {
      const parsed = new URL(String(url || ""), window.location.href);
      if (!["http:", "https:"].includes(parsed.protocol)) return;
      setPendingExternalLink({
        url: parsed.href,
        host: parsed.hostname.replace(/^www\\./, ""),
        label: String(label || parsed.hostname).slice(0, 120),
      });
    } catch { /* Ignore malformed or unsafe links. */ }
  };

  const downloadGeneratedImage = async (attachment) => {
    if (!attachment?.preview_url) return;
    try {
      const response = await fetch(attachment.preview_url);
      if (!response.ok) throw new Error("Image download failed.");
      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      const extension = blob.type.split("/")[1]?.replace(/[^a-z0-9]/gi, "") || "png";
      anchor.href = objectUrl;
      anchor.download = `hudby-generated-image.${extension}`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    } catch {
      window.open(attachment.preview_url, "_blank", "noopener,noreferrer");
    }
  };
  const quoteOwnerId = useId();
  useEffect(() => {
    const clearInactiveSelection = () => {
      if (activeQuoteOwner !== quoteOwnerId && selectedQuote) {
        setSelectedQuote("");
        setQuotePosition(null);
      }
    };
    document.addEventListener("selectionchange", clearInactiveSelection);
    document.addEventListener("hudby-quote-open", clearInactiveSelection);
    return () => {
      document.removeEventListener("selectionchange", clearInactiveSelection);
      document.removeEventListener("hudby-quote-open", clearInactiveSelection);
    };
  }, [quoteOwnerId, selectedQuote]);
  const captureSelection = () => {
    const selection = window.getSelection();
    const value = selection?.toString().trim() || "";
    const anchor = selection?.anchorNode;
    const focus = selection?.focusNode;
    if (!value || !selection?.rangeCount || !markdownRef.current?.contains(anchor) || !markdownRef.current?.contains(focus)) {
      if (activeQuoteOwner === quoteOwnerId) activeQuoteOwner = null;
      setSelectedQuote("");
      setQuotePosition(null);
      return;
    }
    const rect = selection.getRangeAt(0).getBoundingClientRect();
    if (!rect.width && !rect.height) return;
    activeQuoteOwner = quoteOwnerId;
    document.dispatchEvent(new Event("hudby-quote-open"));
    setSelectedQuote(value);
    setQuotePosition({ left: Math.max(12, Math.min(window.innerWidth - 164, rect.left + rect.width / 2 - 82)), top: Math.max(12, rect.top - 46) });
  };
  const applyQuote = () => {
    if (!selectedQuote) return;
    onQuote?.(selectedQuote);
    activeQuoteOwner = null;
    setSelectedQuote("");
    setQuotePosition(null);
    window.getSelection()?.removeAllRanges();
  };
  const isUser = role === "user";
  const responseContent = isUser ? { body: text, sources: [] } : splitSourcesSection(text);
  // Citation chips already identify their source; avoid redundant surrounding "(source)" wrappers.
  if (!isUser) responseContent.body = responseContent.body.replace(/\(\s*(\[[^\]]+\]\(https?:\/\/[^)]+\))\s*\)/gi, "$1").replace(/\(\s*source\s*\)/gi, "");
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
      className={`hudby-chat-message flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}
    >
      <div className="mt-0.5 shrink-0">
        {isUser ? (
          <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full hudby-surface hudby-hairline">{userImage ? <img src={userImage} alt="Your profile" className="h-full w-full rounded-full object-cover" /> : <span className="text-[12px] font-semibold text-white" style={{ background: "linear-gradient(135deg, rgb(var(--hudby-accent-rgb)), rgb(var(--hudby-accent-deep-rgb)))" }}>U</span>}</div>
        ) : modelImage ? (
          <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full hudby-surface hudby-hairline"><img src={modelImage} alt={botName || "Selected AI model"} className="h-full w-full rounded-full object-contain" style={{ filter: theme !== "light" && (String(modelImage || "").toLowerCase().includes(".svg") || String(modelImage || "").toLowerCase().includes("@lobehub/") || String(modelImage || "").toLowerCase().includes("npmmirror.com")) ? "brightness(0) invert(1)" : undefined }} onError={(event) => { event.currentTarget.style.display = "none"; }} /></div>
        ) : botImage ? (
          <BotAvatar image_url={botImage} name={botName} size={32} />
        ) : (
          <div className="flex h-8 w-8 items-center justify-center rounded-full hudby-surface hudby-hairline"><HudbyLogo size={18} /></div>
        )}
      </div>
      <div
        className={isUser
          ? "min-w-0 max-w-[86%] overflow-hidden rounded-2xl px-4 py-3 text-[14px] leading-[1.75] hudby-text"
          : "assistant-message-content min-w-0 w-full flex-1 overflow-visible text-[14px] leading-[1.75] hudby-text"}
        style={isUser ? { background: "linear-gradient(135deg, rgba(139,92,246,0.14), rgba(109,40,217,0.06))", boxShadow: "inset 0 0 0 1px rgba(139,92,246,0.18)" } : undefined}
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
          {!isUser && (isStreaming || thinkingStatus) && (
            <div className="mb-2 flex min-h-8 items-center">
              <LatticeLoader
                status={isStreaming ? "working" : thinkingStatus}
                label={status || "Thinking"}
                elapsed={!isStreaming ? thinkingElapsed : undefined}
                pattern="sweep"
                grid={4}
                cellSize={4}
                fontSize={16}
                step={75}
                gap={1}
                glow
                glowColor="#220e43"
              />
            </div>
          )}
          <div ref={markdownRef} className="hudby-markdown prose prose-sm dark:prose-invert max-w-none break-words prose-p:my-2 prose-headings:font-semibold prose-headings:tracking-tight prose-pre:my-0 prose-pre:bg-transparent prose-pre:p-0 prose-code:before:hidden prose-code:after:hidden prose-code:rounded prose-code:bg-[rgba(var(--hudby-accent-rgb),0.1)] prose-code:px-1 prose-code:py-0.5 prose-a:text-[rgb(var(--hudby-accent-bright-rgb))] prose-a:underline-offset-4"
            onMouseUp={captureSelection}>
            <ReactMarkdown components={{
              a: ({ href, children, ...props }) => (
                <InlineCitation
                  href={href}
                  title={typeof children === "string" ? children : ""}
                  onOpenLink={requestExternalLink}
                />
              ),
              p: ({ children, ...props }) => <p {...props}>{children}</p>,
              pre: ({ children }) => {
              const codeNode = Array.isArray(children) ? children[0] : children;
              const className = codeNode?.props?.className || "";
              const language = className.match(/language-([\w-]+)/)?.[1] || "";
              const raw = extractMarkdownText(codeNode?.props?.children ?? children);
              const structured = resolveStructuredResponse(language, raw);
              if (structured) {
                return <StructuredResponseBlock type={structured.type} payload={structured.payload} onAction={onAction} onOpenLink={requestExternalLink} />;
              }
              // A malformed questionnaire payload must never become a visible code block.
              if (language.toLowerCase() === "hudby-questionnaire") {
                return <p className="my-2 text-[12px] hudby-muted">I need one quick detail before I can continue. Could you tell me a little more about what you need?</p>;
              }
              // Unknown tags, invalid JSON, and ordinary JSON/code remain visible as code.
              return <CodePanel>{children}</CodePanel>;
            } }}>{responseContent.body}</ReactMarkdown>
          </div>
          {!isUser && structuredBlocks.map((block, index) => (
            <StructuredResponseBlock key={block?.type + "-" + index} type={block?.type} payload={block?.payload} onAction={onAction} onOpenLink={requestExternalLink} />
          ))}
          {!isUser && <SourcesTrace sources={[...sources, ...responseContent.sources]} />}
          {selectedQuote && quotePosition && createPortal(<button type="button" onMouseDown={(event) => event.preventDefault()} onClick={applyQuote} className="hudby-quote-action hudby-quote-popover" style={{ position: "fixed", left: quotePosition.left, top: quotePosition.top, zIndex: 9999 }}><span>“</span> Quote</button>, document.body)}
          </>
        )}
        {attachments.some((attachment) => attachment.generated) && (
          <div className="mt-3 space-y-3">
            {attachments.filter((attachment) => attachment.generated).map((attachment) => (
              <figure key={attachment.path || attachment.id || attachment.name} className="overflow-hidden rounded-xl border hudby-border hudby-surface-2">
                {attachment.preview_url && !(attachment.expires_at && Date.parse(attachment.expires_at) <= imageClockNow) ? (
                  <a href={attachment.preview_url} target="_blank" rel="noopener noreferrer" className="block">
                    <img src={attachment.preview_url} alt={attachment.name || "AI-generated image"} className="block h-auto max-h-[520px] w-full object-contain" />
                  </a>
                ) : <div className="hudby-muted px-4 py-8 text-center text-xs">{attachment.expires_at && Date.parse(attachment.expires_at) <= imageClockNow ? "This generated image has expired and was automatically removed." : "Image preview is unavailable."}</div>}
                <figcaption className="flex items-center justify-between gap-3 border-t px-3 py-2 hudby-border">
                  <span className="min-w-0">
                    <span className="hudby-text block truncate text-[11px] font-medium">{attachment.name || "Generated image"}</span>
                    <span className="hudby-muted block text-[9px]">{formatBytes(attachment.size)}</span>
                    {attachment.expires_at && <span className={Date.parse(attachment.expires_at) <= imageClockNow ? "mt-1 block text-[9px] text-amber-500" : "mt-1 block text-[9px] hudby-muted"}>
                      {Date.parse(attachment.expires_at) <= imageClockNow ? "Expired" : `Download before deletion · ${formatImageTimeRemaining(attachment.expires_at, imageClockNow)}`}
                    </span>}
                  </span>
                  <button type="button" onClick={() => downloadGeneratedImage(attachment)}
                    disabled={!attachment.preview_url || !!(attachment.expires_at && Date.parse(attachment.expires_at) <= imageClockNow)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[10px] font-medium hudby-border hudby-text hover:hudby-border disabled:opacity-50">
                    <Download size={12} /> Download
                  </button>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
        {attachments.some((attachment) => !attachment.generated) && (
          <div className={`mt-2 flex flex-wrap gap-2 ${isUser ? "justify-end" : ""}`}>
            {attachments.filter((attachment) => !attachment.generated).map((attachment) => (
              <a key={attachment.path || attachment.id || attachment.name} href={attachment.preview_url || undefined} target={attachment.preview_url ? "_blank" : undefined} rel="noreferrer" className="hudby-message-attachment">
                {attachment.type?.startsWith("image/") && attachment.preview_url ? <img src={attachment.preview_url} alt={attachment.name} /> : <span className="hudby-message-attachment-icon"><Code2 size={14} /></span>}
                <span className="min-w-0"><span className="block truncate">{attachment.name}</span><span className="hudby-muted block text-[9px]">{formatBytes(attachment.size)}</span></span>
              </a>
            ))}
          </div>
        )}
        {!isUser && <ToolSuggestionCard suggestions={toolSuggestions} enabledTools={enabledTools} onEnableTool={onEnableTool} />}
        {!isUser && (
          <AlertDialog open={Boolean(pendingExternalLink)} onOpenChange={(open) => { if (!open) setPendingExternalLink(null); }}>
            <AlertDialogContent className="hudby-surface hudby-border max-w-md" style={{ background: "rgb(var(--hudby-surface-rgb))", borderColor: "rgb(var(--hudby-border-rgb))" }}>
              <AlertDialogHeader>
                <AlertDialogTitle className="hudby-text-bright text-base">Open external website?</AlertDialogTitle>
                <AlertDialogDescription className="hudby-muted text-xs leading-relaxed">
                  You are about to leave Hudby and open an external website in a new tab. Check the destination before continuing.
                </AlertDialogDescription>
              </AlertDialogHeader>
              {pendingExternalLink && (
                <div className="rounded-lg border px-3 py-2 hudby-border hudby-surface-2">
                  <div className="hudby-text text-xs font-semibold">{pendingExternalLink.host}</div>
                  <div className="hudby-muted mt-1 break-all text-[10px]">{pendingExternalLink.url}</div>
                </div>
              )}
              <AlertDialogFooter>
                <AlertDialogCancel className="hudby-muted border hudby-border">Cancel</AlertDialogCancel>
                <AlertDialogAction
                  className="hudby-glass-btn inline-flex items-center gap-2"
                  onClick={() => {
                    if (pendingExternalLink?.url) window.open(pendingExternalLink.url, "_blank", "noopener,noreferrer");
                    setPendingExternalLink(null);
                  }}
                >Open in new tab <ExternalLink size={12} /></AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        )}
      </div>
    </motion.div>
  );
}

export default memo(ChatMessage);

export function ThinkingIndicator({ botImage = undefined, botName = undefined, modelImage = undefined, status = "working", label = "Thinking", elapsed = undefined }) {
  return (
    <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="flex items-center gap-3 py-2">
      <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full hudby-surface hudby-hairline">
        {modelImage ? (
          <img src={modelImage} alt={botName || "Selected AI model"} className="h-full w-full object-contain" />
        ) : botImage ? (
          <BotAvatar image_url={botImage} name={botName} size={32} />
        ) : (
          <HudbyLogo size={18} />
        )}
      </div>
      <div className="flex min-h-8 min-w-0 items-center">
        <LatticeLoader
          status={status}
          label={label}
          elapsed={elapsed}
          pattern="sweep"
          grid={4}
          cellSize={4}
          fontSize={16}
          step={75}
          gap={1}
          glow
          glowColor="#220e43"
        />
      </div>
    </motion.div>
  );
}