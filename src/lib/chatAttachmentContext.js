/**
 * Include extracted text from the most recent user message's attachments only.
 * Tool continuations should not repeatedly inject every historical attachment.
 */
export function buildAttachmentContext(messages = []) {
  const latestUserMessage = [...messages].reverse().find((message) => message?.role === "user");
  const attachments = Array.isArray(latestUserMessage?.attachments) ? latestUserMessage.attachments : [];
  let remaining = 60000;
  const blocks = [];
  const seen = new Set();

  for (const attachment of attachments) {
    if (remaining <= 0) break;
    const identity = String(attachment?.path || attachment?.source_id || attachment?.id || "");
    if (identity && seen.has(identity)) continue;
    if (identity) seen.add(identity);

    const extractedText = String(attachment?.text_content || "");
    const content = extractedText.slice(0, remaining);
    if (content.trim()) {
      blocks.push(`--- Attached file: ${String(attachment?.name || "attachment").slice(0, 160)} ---\n${content}`);
      remaining -= content.length;
    }
  }

  return blocks.join("\n\n");
}
