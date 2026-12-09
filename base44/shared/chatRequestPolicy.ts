const EXTENDED_CHAT_TASK_PATTERN = /\b(?:deep dive|in[- ]depth|comprehensive|detailed|thorough|step[- ]by[- ]step|quarter[- ]by[- ]quarter|full (?:analysis|breakdown|report|model)|financial model|cash runway|scenario analysis|forecast|research|retrieve|browse|web search|search (?:the )?(?:web|internet)|read (?:the )?(?:web|website|site|docs?|documentation|sources?)|analy[sz]e|investigate|compare|(?:build|write|generate|implement|debug|fix|refactor|review|create|modify|update).{0,80}(?:code|coding|script|software|app|application|website|web app|component|function|api|endpoint|typescript|javascript|python|react)|(?:code|coding|script|software|app|application|website|web app|component|function|api|endpoint|typescript|javascript|python|react).{0,80}(?:build|write|generate|implement|debug|fix|refactor|review|create|modify|update))\b/i;

export function getChatMaxTokens(value: unknown = ""): number {
  return EXTENDED_CHAT_TASK_PATTERN.test(String(value).slice(0, 5000)) ? 8192 : 4096;
}
export function isWebResearchRequest(value: unknown = ""): boolean {
  const text = String(value).slice(0, 4000);
  return /\\b(?:research|retrieve|fetch|search\\s+(?:the\\s+)?(?:web|internet|online)|web\\s+search|browse\\s+(?:the\\s+)?(?:web|internet)|look\\s+up|find\\s+.{0,60}\\bonline|read\\s+(?:the\\s+)?(?:web|website|site|url|link|page|article|docs?|documentation|sources?)|look\\s+at\\s+(?:this\\s+)?(?:website|site|url|link)|check\\s+(?:this\\s+)?(?:website|site|url|link)|latest|current|today|recent|breaking\\s+news|news|stock\\s+price|price\\s+today|weather\\s+today)\\b/i.test(text);
}
