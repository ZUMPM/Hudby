import { useImperativeHandle, useLayoutEffect, useRef } from "react";
import { tokenizeConnectors } from "@/components/hudby/connectorMentionTokens";
import { renderConnectorEditor } from "@/components/hudby/connectorEditorContent";
import { getConnectorSelection, readConnectorEditor, setConnectorSelection } from "@/components/hudby/connectorEditorSelection";

export default function useConnectorEditor({ value = "", connectors, onChange, onKeyDown, disabled, readOnly }, ref) {
  const editorRef = useRef(null);
  const signatureRef = useRef(null);
  const composing = useRef(false);
  const syncContent = (nextValue) => {
    const root = editorRef.current;
    if (!root || composing.current) return;
    const tokens = connectors?.length && (nextValue.includes('@') || nextValue.includes('/')) ? tokenizeConnectors(nextValue, connectors) : [{ type: 'text', content: nextValue || '' }];
    const mentions = tokens.filter((token) => token.type === "mention");
    const signature = JSON.stringify(mentions.map((token) => [token.trigger + token.name, token.connector?.favicon_url, token.connector?.provider_url]));
    const actual = Array.from(root.querySelectorAll("[data-connector-mention]"));
    const model = readConnectorEditor(root);
    const matches = actual.length === mentions.length && actual.every((node, index) => node.dataset.connectorMention === mentions[index].trigger + mentions[index].name);
    if (model.text !== nextValue || !matches || signatureRef.current !== signature) {
      const selection = document.activeElement === root ? getConnectorSelection(root, model) : null;
      renderConnectorEditor(root, tokens);
      if (selection) {
        const nextSelection = model.text === nextValue ? selection : { start: nextValue.length, end: nextValue.length };
        setConnectorSelection(root, nextSelection.start, nextSelection.end, nextSelection.backward);
      }
    }
    signatureRef.current = signature;
    root.dataset.empty = String(!nextValue.length);
  };
  useLayoutEffect(() => { syncContent(value); }, [value, connectors]);

  // Preserve the focus/selection/autosize contract used by all three composers.
  useImperativeHandle(ref, () => ({
    focus: (options) => editorRef.current.focus(options),
    setSelectionRange: (start, end = start) => setConnectorSelection(editorRef.current, start, end),
    get selectionStart() { return getConnectorSelection(editorRef.current)?.start ?? 0; },
    get selectionEnd() { return getConnectorSelection(editorRef.current)?.end ?? 0; },
    get value() { return readConnectorEditor(editorRef.current).text; },
    get scrollHeight() { return editorRef.current.scrollHeight; },
    get style() { return editorRef.current.style; },
  }), []);

  const publishInput = (event) => {
    const root = editorRef.current;
    const model = readConnectorEditor(root);
    const selection = getConnectorSelection(root, model);
    root.dataset.empty = String(!model.text.length);
    onChange?.({
      nativeEvent: event.nativeEvent,
      target: { value: model.text, selectionStart: selection?.start ?? model.text.length, selectionEnd: selection?.end ?? model.text.length },
    });
    return model.text;
  };
  const clipboard = (event, cut = false) => {
    const root = editorRef.current;
    const model = readConnectorEditor(root);
    const selection = getConnectorSelection(root, model);
    if (!selection || selection.start === selection.end) return;
    event.preventDefault();
    event.clipboardData.setData("text/plain", model.text.slice(selection.start, selection.end));
    if (cut && !disabled && !readOnly) document.execCommand("delete");
  };
  return {
    editorRef,
    events: {
      onInput: publishInput,
      onCompositionStart: () => { composing.current = true; },
      onCompositionEnd: (event) => { composing.current = false; syncContent(publishInput(event)); },
      onKeyDown: (event) => {
        if (composing.current || event.nativeEvent.isComposing) return;
        if ((event.ctrlKey || event.metaKey) && ["b", "i", "u"].includes(event.key.toLowerCase())) event.preventDefault();
        onKeyDown?.(event);
      },
      onCopy: (event) => clipboard(event),
      onCut: (event) => clipboard(event, true),
      onPaste: (event) => {
        event.preventDefault();
        if (!disabled && !readOnly) document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
      },
      onDrop: (event) => {
        event.preventDefault();
        if (!disabled && !readOnly) document.execCommand("insertText", false, event.dataTransfer.getData("text/plain"));
      },
    },
  };
}