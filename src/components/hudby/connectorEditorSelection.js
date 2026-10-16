const clean = (text) => text.replace(/\u200b/g, "").replace(/\u00a0/g, " ");
const isBlock = (node) => node?.nodeName === "DIV" || node?.nodeName === "P";

// One logical text model drives both saved text and selection offsets.
export function readConnectorEditor(root) {
  let text = "";
  const points = new Map();
  const segments = [];
  const lineBreak = (before, after) => {
    segments.push({ type: "break", start: text.length, end: text.length + 1, before, after });
    text += "\n";
  };
  const visit = (node) => {
    const start = text.length;
    if (node.nodeType === 3 || node.dataset?.connectorMention !== undefined) {
      const type = node.nodeType === 3 ? "text" : "mention";
      text += type === "text" ? clean(node.data) : node.dataset.connectorMention;
      const segment = { node, type, start, end: text.length };
      segments.push(segment);
      points.set(node, segment);
      return;
    }
    const parent = node.parentNode;
    const index = parent ? Array.prototype.indexOf.call(parent.childNodes, node) : 0;
    if (node.nodeName === "BR") {
      // Browsers use a final BR as an empty-line caret placeholder, not text.
      if (node.nextSibling) lineBreak([parent, index], [parent, index + 1]);
      return;
    }
    if (node !== root && isBlock(node) && node.previousSibling) lineBreak([parent, index], [node, 0]);
    const offsets = [text.length];
    node.childNodes.forEach((child) => { visit(child); offsets.push(text.length); });
    points.set(node, { offsets });
    if (node !== root && isBlock(node) && node.nextSibling && !isBlock(node.nextSibling) && node.nextSibling.nodeName !== "BR") {
      lineBreak([node, node.childNodes.length], [parent, index + 1]);
    }
  };
  visit(root);
  return { text, points, segments };
}

export function getConnectorSelection(root, model = readConnectorEditor(root)) {
  const selection = window.getSelection();
  if (!selection?.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return null;
  const offsetFor = (node, offset) => {
    const point = model.points.get(node);
    if (point?.type === "text") return point.start + clean(node.data.slice(0, offset)).length;
    if (point?.type === "mention") return offset === 0 ? point.start : point.end;
    if (point?.offsets) return point.offsets[Math.min(offset, point.offsets.length - 1)];
    const mention = node.parentElement?.closest("[data-connector-mention]");
    return model.points.get(mention)?.end ?? model.text.length;
  };
  return {
    start: offsetFor(range.startContainer, range.startOffset),
    end: offsetFor(range.endContainer, range.endOffset),
    backward: !range.collapsed && selection.anchorNode === range.endContainer && selection.anchorOffset === range.endOffset,
  };
}

export function setConnectorSelection(root, start, end = start, backward = false) {
  const model = readConnectorEditor(root);
  const locate = (position) => {
    const offset = Math.max(0, Math.min(position, model.text.length));
    for (const segment of model.segments) {
      if (offset < segment.start || offset > segment.end) continue;
      if (segment.type === "break") return offset === segment.start ? segment.before : segment.after;
      if (segment.type === "mention") {
        const parent = segment.node.parentNode;
        const index = Array.prototype.indexOf.call(parent.childNodes, segment.node);
        return [parent, index + (offset > segment.start ? 1 : 0)];
      }
      let index = 0;
      let remaining = offset - segment.start;
      while (index < segment.node.data.length && (remaining > 0 || segment.node.data[index] === "\u200b")) {
        if (segment.node.data[index] !== "\u200b") remaining--;
        index++;
      }
      return [segment.node, index];
    }
    return [root, root.childNodes.length];
  };
  const from = locate(start);
  const to = locate(end);
  const selection = window.getSelection();
  const range = document.createRange();
  range.setStart(...from);
  range.setEnd(...to);
  selection.removeAllRanges();
  selection.addRange(range);
  if (backward) selection.setBaseAndExtent(...to, ...from);
}