// Direct DeepSeek API caller for the Code builder — uses our own DEEPSEEK_API_KEY, no Base44 credits.
import { extractUsage, type TokenUsage } from './billing.ts';
import { deepseekRequest, AI_BUSY_MESSAGE } from './deepseekRequest.ts';
import { HUDBY_IDENTITY } from './hudbyIdentity.ts';
import { toInternalModel } from './modelMapping.ts';

// Internal provider model IDs — never exposed to users.
export const CODE_MODELS = ['deepseek-flash', 'deepseek-v4-pro'];

// Thinking is always off: hidden reasoning made every request slow, expensive, and prone to cut-offs.
// Returns parsed JSON when `json` is set, otherwise the raw text.
export async function callDeepSeek(
  prompt: string,
  opts: { json?: boolean; model?: string; maxTokens?: number; base44?: any; userId?: string; continueOnLength?: boolean; maxContinuations?: number; budgetMs?: number } = {},
): Promise<{ result: any; usage: TokenUsage }> {
  const internalModel = toInternalModel(opts.model);
  const model = CODE_MODELS.includes(internalModel) ? internalModel : 'deepseek-flash';
  const messages: any[] = [{ role: 'system', content: HUDBY_IDENTITY }, { role: 'user', content: prompt }];
  const total: TokenUsage = { cache_miss_tokens: 0, cache_hit_tokens: 0, completion_tokens: 0 };
  const maxContinuations = Math.max(0, Math.min(8, Number(opts.maxContinuations ?? 5)));
  let output = '';
  let choice: any = null;
  const generationDeadline = Date.now() + Math.min(100000, Math.max(5000, Number(opts.budgetMs) || 100000));

  for (let continuation = 0; continuation <= maxContinuations; continuation++) {
    const remainingBudgetMs = generationDeadline - Date.now();
    if (remainingBudgetMs < 5000) {
      throw new Error('The AI reached the safe generation time limit. Completed files are saved; click Continue to retry the unfinished file.');
    }
    const r = await deepseekRequest({
      model,
      messages,
      stream: false,
      max_tokens: opts.maxTokens || 16384,
      thinking: { type: 'disabled' },
      ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
    }, { budgetMs: remainingBudgetMs, base44: opts.base44, userId: opts.userId });
    if (!r.ok) throw new Error(`${AI_BUSY_MESSAGE} (AI service ${r.status || 'network'} error)`);

    const data = r.data;
    choice = data.choices?.[0];
    const part = String(choice?.message?.content || '');
    const usage = extractUsage(data.usage);
    total.cache_miss_tokens += usage.cache_miss_tokens;
    total.cache_hit_tokens += usage.cache_hit_tokens;
    total.completion_tokens += usage.completion_tokens;

    if (choice?.finish_reason === 'length') {
      if (!opts.continueOnLength) {
        throw new Error('The AI response was too long and got cut off. Try asking for a smaller piece.');
      }
      if (!part.trim() || continuation >= maxContinuations) {
        throw new Error('The AI response was too long and got cut off after multiple continuation chunks.');
      }
      output += part;
      messages.push({ role: 'assistant', content: part });
      messages.push({
        role: 'user',
        content: 'Continue the exact same file output immediately after the final character you just generated. Do not repeat, summarize, add markdown fences, or restart the file. Output only the missing continuation. Preserve the same syntax, imports, naming, and implementation decisions.',
      });
      continue;
    }

    output += part;
    break;
  }

  if (!opts.json) return { result: output, usage: total };
  const cleaned = output.replace(/^\x60\x60\x60(?:json)?\s*/i, '').replace(/\s*\x60\x60\x60$/i, '').trim();
  try {
    return { result: JSON.parse(cleaned), usage: total };
  } catch {
    throw new Error('The AI returned an unreadable response. Please try again.');
  }
}