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
  opts: { json?: boolean; model?: string; maxTokens?: number; base44?: any; userId?: string } = {},
): Promise<{ result: any; usage: TokenUsage }> {
  const internalModel = toInternalModel(opts.model);
  const r = await deepseekRequest({
    model: CODE_MODELS.includes(internalModel) ? internalModel : 'deepseek-flash',
    messages: [{ role: 'system', content: HUDBY_IDENTITY }, { role: 'user', content: prompt }],
    stream: false,
    max_tokens: opts.maxTokens || 16384,
    thinking: { type: 'disabled' },
    ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
  }, { budgetMs: 240000, base44: opts.base44, userId: opts.userId });
  if (!r.ok) throw new Error(`${AI_BUSY_MESSAGE} (AI service ${r.status || 'network'} error)`);

  const data = r.data;
  const choice = data.choices?.[0];
  const text = choice?.message?.content || '';
  if (choice?.finish_reason === 'length') throw new Error('The AI response was too long and got cut off. Try asking for a smaller piece.');
  const usage = extractUsage(data.usage);
  if (!opts.json) return { result: text, usage };

  const cleaned = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
  try {
    return { result: JSON.parse(cleaned), usage };
  } catch {
    throw new Error('The AI returned an unreadable response. Please try again.');
  }
}