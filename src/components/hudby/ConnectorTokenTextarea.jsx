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

function MentionPill({ name, connector }) {
  let domain = "";
  try {
    domain = connector?.provider_url ? new URL(connector.provider_url).hostname : "";
  } catch {}
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md px-1.5 align-middle"
      style={{
        background: "rgba(139,92,246,0.14)",
        boxShadow: "inset 0 0 0 1px rgba(139,92,246,0.25)",
      }}
    >
      <span
        className="inline-flex h-3.5 w-3.5 items-center justify-center overflow-hidden rounded-full shrink-0"
        style={{ background: "rgb(var(--hudby-surface-3-rgb))" }}
      >
        <Favicon domain={domain} url={connector?.favicon_url} size={14} />
      </span>
      <span style={{ color: "rgb(var(--hudby-accent-bright-rgb))", fontWeight: 500 }}>
        {name}
      </span>
    </span>
  );
}

// A textarea with an overlay that highlights /ConnectorName and @ConnectorName
// tokens as styled pills with favicons. The textarea text is transparent (only
// the caret is visible); the overlay renders the visible text with highlighting.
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

  return (
    <div className={`relative w-full ${wrapperClassName}`}>
      {/* Highlight overlay */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words ${overlayClassName}`}
        style={{
          ...overlayStyle,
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
            <span key={i} style={{
              background: "rgba(139,92,246,0.12)",
              borderRadius: "3px",
              color: "rgb(var(--hudby-accent-bright-rgb))",
              fontWeight: 500,
              boxShadow: "inset 0 0 0 1px rgba(139,92,246,0.2)",
              position: "relative",
            }}>
              <span style={{
                position: "absolute",
                left: "0",
                top: "50%",
                transform: "translateY(-50%)",
                width: "9px",
                height: "9px",
                overflow: "hidden",
                borderRadius: "2px",
                background: "rgb(var(--hudby-surface-3-rgb))",
                zIndex: 1,
              }}>
                <Favicon domain={domain} url={tok.connector?.favicon_url} size={9} />
              </span>
              <span style={{ opacity: 0 }}>{tok.trigger}</span>{tok.name}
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
          color: "transparent",
          caretColor: "rgb(var(--hudby-text-bright-rgb))",
          fontFamily: "inherit",
          letterSpacing: "inherit",
          wordSpacing: "inherit",
          overflowWrap: "break-word",
          tabSize: 4,
        }}
        {...props}
      />
    </div>
  );
});

export default ConnectorTokenTextarea;