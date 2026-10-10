// Shared bot utilities — prompt compilation, knowledge formatting, validation.

export const MAX_DESCRIPTION_WORDS = 20;

// Fields returned in public directory queries (never expose prompt config or knowledge).
export const PUBLIC_BOT_FIELDS = [
  'id', 'name', 'description', 'image_url', 'visibility',
  'upvotes', 'downvotes', 'chat_count', 'created_date', 'updated_date', 'created_by_id',
];

export function countWords(text: string): number {
  return (text || '').trim().split(/\s+/).filter(Boolean).length;
}

export function validateBotData(data: any): string | null {
  if (!data.name?.trim()) return 'Bot name is required';
  if (!data.description?.trim()) return 'Description is required';
  const words = countWords(data.description);
  if (words > MAX_DESCRIPTION_WORDS) return `Description must be ${MAX_DESCRIPTION_WORDS} words or fewer (currently ${words})`;
  return null;
}

// Compile structured prompt fields into a coherent system instruction.
export function compileBotPrompt(bot: any): string {
  if (bot.main_instructions?.trim()) return bot.main_instructions.trim();

  const sections: string[] = [];

  if (bot.name) sections.push(`You are "${bot.name}".`);

  if (bot.identity_role?.trim()) {
    sections.push(`## Identity\nYou are ${bot.identity_role.trim()}.`);
  }

  if (bot.primary_purpose?.trim()) {
    sections.push(`## Purpose\nYour primary purpose is to ${bot.primary_purpose.trim()}.`);
  }

  if (bot.key_responsibilities?.trim()) {
    sections.push(`## Key Responsibilities\n${bot.key_responsibilities.trim()}`);
  }

  if (bot.preferred_workflow?.trim()) {
    sections.push(`## Workflow\nWhen working on a task, follow this approach:\n${bot.preferred_workflow.trim()}`);
  }

  if (bot.response_style?.trim()) {
    sections.push(`## Response Style\n${bot.response_style.trim()}`);
  }

  if (bot.output_format?.trim()) {
    sections.push(`## Output Format\n${bot.output_format.trim()}`);
  }

  if (bot.things_to_avoid?.trim()) {
    sections.push(`## Avoid\n${bot.things_to_avoid.trim()}`);
  }

  if (bot.good_examples?.trim()) {
    sections.push(`## Examples of Good Responses\n${bot.good_examples.trim()}`);
  }

  if (bot.ambiguous_handling?.trim()) {
    sections.push(`## Handling Ambiguous Requests\n${bot.ambiguous_handling.trim()}`);
  }

  if (bot.follow_up_questions?.trim()) {
    sections.push(`## When to Ask Follow-up Questions\n${bot.follow_up_questions.trim()}`);
  }

  if (bot.rules_limitations?.trim()) {
    sections.push(`## Rules and Limitations\n${bot.rules_limitations.trim()}`);
  }

  if (bot.additional_instructions?.trim()) {
    sections.push(`## Additional Instructions\n${bot.additional_instructions.trim()}`);
  }

  if (sections.length === 0) {
    return `You are "${bot.name || 'an AI assistant'}". Answer helpfully, clearly, and concisely. Use markdown for structure when helpful.`;
  }

  return sections.join('\n\n');
}

// Format knowledge docs into a context string for the AI.
export function formatKnowledge(docs: any[]): string {
  const ready = (docs || []).filter((d) => d.status === 'ready' && d.content?.trim());
  if (ready.length === 0) return '';

  const MAX_TOTAL = 24000;
  const parts: string[] = [];
  let totalLen = 0;

  for (const doc of ready) {
    const content = doc.content.trim();
    const remaining = MAX_TOTAL - totalLen;
    if (remaining <= 100) break;
    const truncated = content.length > remaining ? content.slice(0, remaining) + '\n[...truncated]' : content;
    parts.push(`### ${doc.title}\n${truncated}`);
    totalLen += truncated.length + doc.title.length + 10;
  }

  if (parts.length === 0) return '';

  return `\n\n## Reference Documentation\nYou have access to the following reference material. Use it to answer questions when the user's question depends on it, prioritizing this material over your general knowledge when relevant. Do not mention that you are using reference documentation unless the user asks.\n\n${parts.join('\n\n')}`;
}

// Strip a bot to public-safe fields for directory queries.
export function toPublicBot(bot: any): any {
  const out: any = {};
  for (const f of PUBLIC_BOT_FIELDS) {
    if (bot[f] !== undefined) out[f] = bot[f];
  }
  return out;
}