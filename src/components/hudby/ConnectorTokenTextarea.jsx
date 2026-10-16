import { forwardRef } from "react";
import Favicon from "@/components/connectors/Favicon";

// Tokenizes text to find /ConnectorName or @ConnectorName patterns that
// match one of the user's connected connectors.
export function tokenizeConnectors(text, connectors) {
  const names = (connectors || [])
    .map((c) => c.provider_name)
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  if (names.length === 0 || !text) return [{ type: "text", content: text || "" }];

  const escaped = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`([/@])(${escaped.join("|")})(?=[\\s]|$)`, "g");
  const tokens = [];
  let lastIdx = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIdx)
      tokens.push({ type: "text", content: text.slice(lastIdx, match.index) });
    const conn = connectors.find((c) => c.provider_name === match[2]);
    tokens.push({ type: "mention", trigger: match[1], name: match[2], connector: conn });
    lastIdx = match.index + match[0].length;
  }
  if (lastIdx < text.length)
    tokens.push({ type: "text", content: text.slice(lastIdx) });
  return tokens;
}

// A textarea with an overlay that highlights /ConnectorName and @ConnectorName
// tokens as styled pills with favicons. The textarea text is transparent (only
// the caret is visible); the overlay renders the visible text with highlighting.
// Crucially, the overlay renders the SAME characters as the textarea (trigger
// is opacity:0, not replaced), so every character width matches and the caret
// stays perfectly aligned.
const ConnectorTokenTextarea = forwardRef(function ConnectorTokenTextarea(
  {
    value,
    connectors,
    overlayClassName = "",
    overlayStyle,
    textareaClassName = "",
    textareaStyle,
    wrapperClassName = "",
    placeholder,
    ...props
  },
  ref
) {
  const tokens = tokenizeConnectors(value, connectors);
  const typography = {
    fontFamily: "inherit",
    fontWeight: "inherit",
    letterSpacing: "inherit",
    wordSpacing: "inherit",
    fontVariantLigatures: "none",
    overflowWrap: "break-word",
    tabSize: 4,
  };

  return (
    <div className={`relative w-full ${wrapperClassName}`}>
      {/* Highlight overlay — identical text metrics to the textarea */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words ${overlayClassName}`}
        style={{
          ...overlayStyle,
          ...typography,
          color: overlayStyle?.color || "rgb(var(--hudby-text-bright-rgb))",
        }}
      >
        {tokens.map((tok, i) => {
          if (tok.type === "text") return <span key={i}>{tok.content}</span>;
          let domain = "";
          try {
            domain = tok.connector?.provider_url ? new URL(tok.connector.provider_url).hostname : "";
          } catch {}
          return (
            <span key={i} className="connector-input-mention">
              {/* Trigger rendered invisible — occupies its real width so the
                  caret in the textarea below aligns perfectly */}
              <span style={{ position: "relative", display: "inline-block", width: "0.95em", height: "0.95em", verticalAlign: "middle" }}>
                <span style={{ opacity: 0 }}>{tok.trigger}</span>
                <span style={{
                  position: "absolute",
                  left: 0,
                  top: "50%",
                  transform: "translateY(-50%)",
                  width: "100%",
                  height: "100%",
                  borderRadius: "0.15em",
                  overflow: "hidden",
                  background: "rgb(var(--hudby-surface-3-rgb))",
                  zIndex: 1,
                }}>
                  <Favicon domain={domain} url={tok.connector?.favicon_url} size={14} style={{ width: "100%", height: "100%", borderRadius: 0 }} />
                </span>
              </span>
              {tok.name}
            </span>
          );
        })}
      </div>
      {/* Textarea — transparent text, visible caret */}
      <textarea
        ref={ref}
        value={value}
        placeholder={placeholder}
        className={`relative w-full resize-none bg-transparent ${textareaClassName}`}
        style={{
          ...textareaStyle,
          ...typography,
          color: "transparent",
          caretColor: "rgb(var(--hudby-text-bright-rgb))",
        }}
        {...props}
      />
    </div>
  );
});

export default ConnectorTokenTextarea;