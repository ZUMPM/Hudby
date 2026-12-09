const EXTENDED_CHAT_TASK_PATTERN = /\b(?:deep dive|in[- ]depth|comprehensive|detailed|thorough|step[- ]by[- ]step|quarter[- ]by[- ]quarter|full (?:analysis|breakdown|report|model)|financial model|cash runway|scenario analysis|forecast|research|retrieve|browse|web search|search (?:the )?(?:web|internet)|read (?:the )?(?:web|website|site|docs?|documentation|sources?)|analy[sz]e|investigate|compare|(?:build|write|generate|implement|debug|fix|refactor|review|create|modify|update).{0,80}(?:code|coding|script|software|app|application|website|web app|component|function|api|endpoint|typescript|javascript|python|react)|(?:code|coding|script|software|app|application|website|web app|component|function|api|endpoint|typescript|javascript|python|react).{0,80}(?:build|write|generate|implement|debug|fix|refactor|review|create|modify|update))\b/i;

export function getChatMaxTokens(value: unknown = ""): number {
  return EXTENDED_CHAT_TASK_PATTERN.test(String(value).slice(0, 5000)) ? 8192 : 4096;
}
