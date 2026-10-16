import { forwardRef } from "react";
import useConnectorEditor from "@/components/hudby/useConnectorEditor";
export { tokenizeConnectors } from "@/components/hudby/connectorMentionTokens";

// The visible text and pills are the editor itself, so the browser positions
// the caret using their actual widths. There is no transparent textarea overlay.
const ConnectorTokenTextarea = forwardRef(function ConnectorTokenTextarea(
  {
    value = "", connectors, onChange, onKeyDown, disabled, readOnly, rows = 1,
    overlayClassName: _overlayClassName, overlayStyle, textareaClassName = "", textareaStyle,
    wrapperClassName = "", placeholder, ...props
  }, ref
) {
  const { editorRef, events } = useConnectorEditor({ value, connectors, onChange, onKeyDown, disabled, readOnly }, ref);
  return (
    <div className={`relative w-full ${wrapperClassName}`}>
      <div
        {...props}
        {...events}
        ref={editorRef}
        role="textbox"
        aria-multiline="true"
        aria-label={props["aria-label"] || placeholder || "Message"}
        aria-disabled={disabled || undefined}
        aria-readonly={readOnly || undefined}
        contentEditable={!disabled && !readOnly}
        suppressContentEditableWarning
        tabIndex={disabled ? -1 : 0}
        data-placeholder={placeholder}
        className={`connector-token-editor relative w-full resize-none bg-transparent ${textareaClassName} ${disabled ? "opacity-50" : ""}`}
        style={{
          ...textareaStyle,
          minHeight: `${rows}lh`, maxHeight: textareaStyle?.maxHeight || "200px",
          color: overlayStyle?.color || "rgb(var(--hudby-text-bright-rgb))",
          caretColor: "rgb(var(--hudby-text-bright-rgb))",
        }}
      />
    </div>
  );
});

export default ConnectorTokenTextarea;