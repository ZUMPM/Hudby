import { forwardRef, useRef } from "react";
import ConnectorInputMention from "@/components/hudby/ConnectorInputMention";
import { createMentionDisplay, restoreMentionDisplay } from "@/components/hudby/connectorMentionDisplay";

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
const ConnectorTokenTextarea = forwardRef(function ConnectorTokenTextarea(
  {
    value,
    onChange,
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
  const display = createMentionDisplay(tokens);
  const overlayRef = useRef(null);
  const notifyChange = (event, next, start, end = start) => {
    onChange?.({ ...event, target: { value: next, selectionStart: start, selectionEnd: end } });
  };
  const handleChange = (event) => {
    const input = event.currentTarget;
    notifyChange(event, restoreMentionDisplay(input.value, display), input.selectionStart, input.selectionEnd);
  };
  const handleClipboard = (event, cut = false) => {
    const input = event.currentTarget;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    if (!display.triggers.size || start === end) return;
    event.clipboardData.setData("text/plain", value.slice(start, end));
    event.preventDefault();
    if (cut && !input.readOnly && !input.disabled) {
      notifyChange(event, value.slice(0, start) + value.slice(end), start);
      requestAnimationFrame(() => input.setSelectionRange(start, start));
    }
  };
  const typography = {
    fontFamily: "inherit", fontWeight: "inherit", letterSpacing: "inherit",
    wordSpacing: "inherit", fontVariantLigatures: "none", overflowWrap: "break-word", tabSize: 4,
  };

  return (
    <div className={`relative w-full ${wrapperClassName}`}>
      {/* Highlight overlay */}
      <div
        ref={overlayRef}
        aria-hidden="true"
        className={`pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words ${overlayClassName}`}
        style={{
          ...overlayStyle,
          ...typography,
          color: overlayStyle?.color || "rgb(var(--hudby-text-bright-rgb))",
        }}
      >
        {tokens.map((tok, i) => tok.type === "text"
          ? <span key={i}>{tok.content}</span>
          : <ConnectorInputMention key={i} name={tok.name} connector={tok.connector} />
        )}
      </div>
      {/* Textarea — transparent text, visible caret */}
      <textarea
        ref={ref}
        value={display.text}
        placeholder={placeholder}
        className={`relative w-full resize-none bg-transparent ${textareaClassName}`}
        style={{
          ...textareaStyle,
          ...typography,
          color: "transparent",
          caretColor: "rgb(var(--hudby-text-bright-rgb))",
        }}
        {...props}
        onChange={handleChange}
        onCopy={(event) => handleClipboard(event)}
        onCut={(event) => handleClipboard(event, true)}
        onScroll={(event) => {
          if (overlayRef.current) {
            overlayRef.current.scrollTop = event.currentTarget.scrollTop;
            overlayRef.current.scrollLeft = event.currentTarget.scrollLeft;
          }
          props.onScroll?.(event);
        }}
      />
    </div>
  );
});

export default ConnectorTokenTextarea;