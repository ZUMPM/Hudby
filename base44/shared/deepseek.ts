// Legacy Code Builder helper name retained for compatibility; all requests now route through OpenRouter.
import { addUsage, extractUsage, type TokenUsage } from './billing.ts';
import { deepseekRequest, AI_BUSY_MESSAGE } from './deepseekRequest.ts';
import { hudbyIdentityForModel } from './hudbyIdentity.ts';
import { toInternalModel, getZeroUsageCodeFallbackModel, PARETO_CODE_MODEL } from './modelMapping.ts';

// Internal provider model IDs — never exposed to users.
export const CODE_MODELS = ['deepseek-flash', 'deepseek-v4-pro'];

// Thinking is always off: hidden reasoning made every request slow, expensive, and prone to cut-offs.
// Returns parsed JSON when `json` is set, otherwise the raw text.
export async function callDeepSeek(
  prompt: string,
  opts: { json?: boolean; deferJsonParsing?: boolean; model?: string; maxTokens?: number; base44?: any; userId?: string; continueOnLength?: boolean; maxContinuations?: number; budgetMs?: number; sessionId?: string; source?: string; costTier?: string } = {},
): Promise<{ result: any; usage: TokenUsage }> {
  const internalModel = toInternalModel(opts.model);
  let model = CODE_MODELS.includes(internalModel) ? internalModel : (internalModel.startsWith('deepseek-') ? 'deepseek-flash' : internalModel);
  const messages: any[] = [{ role: 'system', content: hudbyIdentityForModel(model) }, { role: 'user', content: prompt }];
  let total: TokenUsage = { cache_miss_tokens: 0, cache_hit_tokens: 0, completion_tokens: 0 };
  const maxContinuations = Math.max(0, Math.min(8, Number(opts.maxContinuations ?? 5)));
  let output = '';
  let choice: any = null;
  const defaultBudgetMs = opts.source === 'code' ? 95000 : 100000;
  const generationDeadline = Date.now() + Math.min(130000, Math.max(5000, Number(opts.budgetMs) || (opts.source === 'code' ? 125000 : defaultBudgetMs)));

  for (let continuation = 0; continuation <= maxContinuations; continuation++) {
    const remainingBudgetMs = generationDeadline - Date.now();
    if (remainingBudgetMs < 5000) {
      throw new Error('The AI reached the safe generation time limit. Completed files are saved; click Continue to retry the unfinished file.');
    }
    const requestPayload: any = {
      model,
      messages,
      stream: false,
      max_tokens: opts.maxTokens || 16384,
      thinking: { type: 'disabled' },
      ...(opts.json ? { response_format: { type: 'json_object' } } : {}),
      ...(opts.sessionId ? { session_id: String(opts.sessionId).slice(0, 128) } : {}),
    };
    let r = await deepseekRequest(requestPayload, { budgetMs: remainingBudgetMs, base44: opts.base44, userId: opts.userId, source: opts.source || 'code', costTier: opts.costTier });
    // A zero-usage OpenRouter response is safe to fail over only after
    // deepseekRequest has released its reservation. Do not replay billable or
    // ambiguous requests. Use OpenRouter Auto as the single backup route.
    if (!r.ok && opts.source === 'code' && (r as any).retryableZeroUsage === true) {
      const retryBudgetMs = generationDeadline - Date.now();
      const fallbackModel = getZeroUsageCodeFallbackModel(model);
      if (retryBudgetMs >= 15000 && fallbackModel && fallbackModel !== model) {
        console.warn('[codeBuilder] confirmed zero-usage response; switching to backup coding route', {
          primaryModel: model,
          fallbackModel,
          retryBudgetMs,
          sessionId: opts.sessionId || null,
        });
        const fallbackPayload = { ...requestPayload, model: fallbackModel };
        if (fallbackModel === PARETO_CODE_MODEL) fallbackPayload.reasoning = { effort: 'minimal' };
        r = await deepseekRequest(fallbackPayload, { budgetMs: retryBudgetMs, base44: opts.base44, userId: opts.userId, source: opts.source || 'code', costTier: opts.costTier });
        if (r.ok) model = fallbackModel;
      }
    }
    // Many OpenRouter models support normal text generation but not the optional
    // OpenAI JSON response_format parameter. Keep the JSON-only prompt and retry
    // without that optional parameter instead of rejecting an otherwise capable model.
    if (!r.ok && opts.json && (r.status === 400 || r.status === 422)) {
      const compatiblePayload = { ...requestPayload };
      delete compatiblePayload.response_format;
      r = await deepseekRequest(compatiblePayload, { budgetMs: remainingBudgetMs, base44: opts.base44, userId: opts.userId, source: opts.source || 'code' });
    }
    if (!r.ok) {
      const detail = String(r.error || '').replace(/\s+/g, ' ').slice(0, 300);
      if (r.status === 402) {
        const error: any = new Error(detail || 'Your available Hudby credits are too low to continue this build. No OpenRouter request was sent.');
        error.code = 'insufficient_credits';
        error.status = 402;
        throw error;
      }
      if (r.status === 400 || r.status === 422 || r.status === 429 || r.rateLimited) throw new Error(detail || 'Hudby Free could not complete this Code request. Please try again shortly.');
      throw new Error(AI_BUSY_MESSAGE + " (AI provider " + (r.status || "network") + " error)" + (detail ? ": " + detail : ""));
    }

    const data = r.data;
    choice = data.choices?.[0];
    const part = String(choice?.message?.content || '');
    const usage = extractUsage(data.usage);
    total = addUsage(total, usage);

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
        content: opts.json
          ? 'Continue the exact same JSON object immediately after the final character. Do not repeat or summarize prior content, do not add markdown fences, and output only the remaining JSON characters needed to complete the object.'
          : 'Continue the exact same file output immediately after the final character you just generated. Do not repeat, summarize, add markdown fences, or restart the file. Output only the missing continuation. Preserve the same syntax, imports, naming, and implementation decisions.',
      });
      continue;
    }

    output += part;
    break;
  }

  if (!opts.json || opts.deferJsonParsing) return { result: output, usage: total };
  const cleaned = output.replace(/^\x60\x60\x60(?:json)?\s*/i, '').replace(/\s*\x60\x60\x60$/i, '').trim();
  try {
    return { result: JSON.parse(cleaned), usage: total };
  } catch {
    throw new Error('The AI returned an unreadable response. Please try again.');
  }
}