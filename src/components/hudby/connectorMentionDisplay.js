// A one-character, one-em display slot keeps native caret indexes unchanged.
export const MENTION_SLOT = "\u2003";

export function createMentionDisplay(tokens) {
  let text = "";
  const triggers = new Map();
  for (const token of tokens) {
    if (token.type === "text") text += token.content;
    else {
      triggers.set(text.length, token.trigger);
      text += MENTION_SLOT + token.name;
    }
  }
  return { text, triggers };
}

// Restore only existing display slots, leaving ordinary pasted spaces alone.
export function restoreMentionDisplay(next, previous) {
  let start = 0;
  while (start < previous.text.length && start < next.length && previous.text[start] === next[start]) start++;
  let oldEnd = previous.text.length;
  let newEnd = next.length;
  while (oldEnd > start && newEnd > start && previous.text[oldEnd - 1] === next[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }
  const delta = next.length - previous.text.length;
  return next.split("").map((char, index) => {
    if (char !== MENTION_SLOT) return char;
    const oldIndex = index < start ? index : index >= newEnd ? index - delta : -1;
    return previous.triggers.get(oldIndex) || char;
  }).join("");
}