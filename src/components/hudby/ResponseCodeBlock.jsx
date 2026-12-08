import { useId, useState } from "react";
import { Check, ChevronDown, Copy, WrapText, Eye, Code2 } from "lucide-react";
import { createStaticHtmlPreviewDocument, isPreviewableHtml } from "@/lib/safeHtmlPreview";
import "./ResponseCodeBlock.css";

function getText(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(getText).join("");
  if (node?.props?.children != null) return getText(node.props.children);
  return "";
}

export default function ResponseCodeBlock({ code = "", language = "", title = "" }) {
  const [copied, setCopied] = useState(false);
  const [wrapped, setWrapped] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  const previewId = useId();
  const source = String(code ?? "");
  const lines = source.replace(/\n$/, "").split("\n");
  const htmlPreview = isPreviewableHtml(source, language);
  const displayLanguage = String(language || "code").replace(/[^a-z0-9_+-]/gi, "").slice(0, 16).toUpperCase() || "CODE";
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(source);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch { /* Clipboard may be unavailable in embedded contexts. */ }
  };
  const isLong = lines.length > 22;
  const diff = displayLanguage === "DIFF";
  return (
    <section className="hudby-response-code my-3 overflow-hidden rounded-xl" aria-label={`${displayLanguage} code block`}>
      <header className="hudby-response-code__header">
        <div className="flex min-w-0 items-center gap-2">
          <Code2 size={13} aria-hidden="true" className="shrink-0 opacity-65" />
          <span className="hudby-response-code__language">{title || displayLanguage}</span>
          <span className="hudby-response-code__meta">{lines.length} {lines.length === 1 ? "line" : "lines"}</span>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <button type="button" className="hudby-response-code__action" onClick={() => setWrapped((value) => !value)} aria-pressed={wrapped} title={wrapped ? "Disable line wrapping" : "Wrap long lines"}>
            <WrapText size={12} /> <span className="hidden sm:inline">{wrapped ? "Scroll" : "Wrap"}</span>
          </button>
          {htmlPreview && (
            <button type="button" className="hudby-response-code__action" onClick={() => setPreviewOpen((value) => !value)} aria-expanded={previewOpen} aria-controls={previewId}>
              <Eye size={12} /> <span>{previewOpen ? "Hide preview" : "Preview"}</span>
            </button>
          )}
          <button type="button" className="hudby-response-code__action" onClick={copy} aria-label={copied ? "Code copied" : "Copy code"}>
            {copied ? <Check size={12} /> : <Copy size={12} />} <span>{copied ? "Copied" : "Copy"}</span>
          </button>
        </div>
      </header>
      <pre className={`hudby-response-code__pre ${wrapped ? "is-wrapped" : ""} ${isLong && !expanded ? "is-collapsed" : ""} ${expanded ? "is-expanded" : ""}`} dir="ltr" tabIndex={0}>
        <code>{lines.map((line, index) => {
          const isAdded = diff && line.startsWith("+") && !line.startsWith("+++");
          const isRemoved = diff && line.startsWith("-") && !line.startsWith("---");
          return (
            <span key={index} className={`hudby-response-code__line ${isAdded ? "is-added" : ""} ${isRemoved ? "is-removed" : ""}`}>
              <span className="hudby-response-code__number" aria-hidden="true">{index + 1}</span>
              <span className="hudby-response-code__source">{line || " "}</span>
            </span>
          );
        })}</code>
      </pre>
      {isLong && (
        <footer className="hudby-response-code__footer">
          <button type="button" onClick={() => setExpanded((value) => !value)} aria-expanded={expanded}>
            <ChevronDown size={12} className={expanded ? "rotate-180" : ""} />
            {expanded ? "Show less" : `Show all ${lines.length} lines`}
          </button>
        </footer>
      )}
      {previewOpen && htmlPreview && (
        <div id={previewId} className="hudby-response-code__preview">
          <div className="hudby-response-code__preview-label"><Eye size={11} /> Static HTML preview · scripts and network access disabled</div>
          <iframe
            title="Isolated HTML code preview"
            sandbox=""
            referrerPolicy="no-referrer"
            loading="lazy"
            srcDoc={createStaticHtmlPreviewDocument(source)}
          />
        </div>
      )}
    </section>
  );
}

export function ResponseCodeBlockFromMarkdown({ children }) {
  const node = Array.isArray(children) ? children[0] : children;
  const className = node?.props?.className || "";
  const language = className.match(/language-([\w-]+)/)?.[1] || "";
  return <ResponseCodeBlock code={getText(node?.props?.children ?? children)} language={language} />;
}
