// Keep the stored /Name or @Name intact while displaying an atomic mention.
export function tokenizeConnectors(text, connectors) {
  const names = (connectors || []).map((c) => c.provider_name).filter(Boolean).sort((a, b) => b.length - a.length);
  if (!names.length || !text) return [{ type: "text", content: text || "" }];
  const escaped = names.map((name) => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const regex = new RegExp(`([/@])(${escaped.join("|")})(?=[\\s]|$)`, "g");
  const tokens = [];
  let lastIndex = 0;
  let match;
  while ((match = regex.exec(text)) !== null) {
    if (match.index > lastIndex) tokens.push({ type: "text", content: text.slice(lastIndex, match.index) });
    tokens.push({ type: "mention", trigger: match[1], name: match[2], connector: connectors.find((c) => c.provider_name === match[2]) });
    lastIndex = match.index + match[0].length;
  }
  if (lastIndex < text.length) tokens.push({ type: "text", content: text.slice(lastIndex) });
  return tokens;
}