import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import {
  DEFAULT_MODEL, MODEL_API_MAP, DEEPSEEK_PRICING, extractUsage,
} from './billing.ts';
import { getWallet, chargeUsage } from './usageBilling.ts';
import { compileBotPrompt, formatKnowledge } from './botUtils.ts';
import { deepseekRequest, checkRpm } from './deepseekRequest.ts';

// Same hash as the frontend ApiKeys page — used to look up keys without storing the raw key.
export function simpleHash(key: string): string {
  let h = 0;
  for (let i = 0; i < key.length; i++) { h = ((h << 5) - h) + key.charCodeAt(i); h |= 0; }
  return `hash_${Math.abs(h).toString(16)}`;
}

export const API_MODELS = [
  { id: 'deepseek-flash', object: 'model', created: 1700000000, owned_by: 'hudby' },
  { id: 'deepseek-v4-pro', object: 'model', created: 1700000000, owned_by: 'hudby' },
];

export async function handleModels(_req: Request): Promise<Response> {
  return Response.json({ object: 'list', data: API_MODELS });
}

// ── Anthropic Messages API format (Claude-style) ──
// Translates /v1/messages requests to our internal DeepSeek call and returns the Anthropic response shape.
export async function handleMessages(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);

    // Auth — same multi-header approach as the OpenAI endpoint.
    const authHeader = req.headers.get('authorization') || '';
    let apiKey = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!apiKey) apiKey = (req.headers.get('x-api-key') || '').trim();
    if (!apiKey) apiKey = (req.headers.get('api-key') || '').trim();
    if (!apiKey) return Response.json({ type: 'error', error: { type: 'authentication_error', message: 'Missing API key.' } }, { status: 401 });

    const hash = simpleHash(apiKey);
    const keyPage = await base44.asServiceRole.entities.ApiKey.filter(
      { key_hash: hash, status: 'active' },
      { limit: 1 }
    );
    const keyRecord = keyPage.items?.[0];
    if (!keyRecord) return Response.json({ type: 'error', error: { type: 'authentication_error', message: 'Invalid or revoked API key.' } }, { status: 401 });

    const userId = keyRecord.created_by_id;

    // ── Parse Anthropic Messages request ──
    const body = await req.json().catch(() => ({}));
    const rawMessages = Array.isArray(body.messages) ? body.messages : [];
    if (rawMessages.length === 0) {
      return Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'messages array is required' } }, { status: 400 });
    }

    // Anthropic content blocks: content can be a string or an array of {type, text}.
    // Flatten to simple {role, content} strings for DeepSeek.
    const flattenContent = (content) => {
      if (typeof content === 'string') return content;
      if (Array.isArray(content)) {
        return content
          .filter((b) => b.type === 'text' && typeof b.text === 'string')
          .map((b) => b.text)
          .join('\n');
      }
      return '';
    };

    let messages = rawMessages.map((m) => ({ role: m.role, content: flattenContent(m.content) }));

    // Anthropic sends the system prompt as a top-level `system` field, not in messages.
    if (body.system) {
      const sysText = typeof body.system === 'string' ? body.system : flattenContent(body.system);
      if (sysText) messages = [{ role: 'system', content: sysText }, ...messages];
    }

    const modelKey = keyRecord.model || DEFAULT_MODEL;
    const apiModel = MODEL_API_MAP[modelKey] || MODEL_API_MAP[DEFAULT_MODEL];
    const modelConfig = DEEPSEEK_PRICING[modelKey] || DEEPSEEK_PRICING[DEFAULT_MODEL];
    const botId = keyRecord.bot_id || null;

    // ── Wallet ──
    const wallet = await getWallet(base44, userId);
    if (!wallet || wallet.balance <= 0) {
      return Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'This API key has no credits remaining.' } }, { status: 402 });
    }

    try { await checkRpm(base44, userId); }
    catch (e: any) { return Response.json({ type: 'error', error: { type: 'rate_limit_error', message: e.message } }, { status: 429 }); }

    // ── Bot ──
    if (botId) {
      const botPage = await base44.asServiceRole.entities.Bot.filter({ id: botId }, { limit: 1 });
      const botRecord = botPage.items?.[0];
      if (botRecord) {
        const compiledPrompt = compileBotPrompt(botRecord);
        const knowledge = formatKnowledge(botRecord.knowledge_docs || []);
        const systemContent = knowledge ? compiledPrompt + knowledge : compiledPrompt;
        if (messages.length > 0 && messages[0].role === 'system') {
          messages[0] = { role: 'system', content: systemContent };
        } else {
          messages = [{ role: 'system', content: systemContent }, ...messages];
        }
      }
    }

    // ── Call DeepSeek ──
    const dsApiKey = secrets.get('DEEPSEEK_API_KEY');
    if (!dsApiKey) return Response.json({ type: 'error', error: { type: 'api_error', message: 'AI service not configured' } }, { status: 503 });

    const startTime = Date.now();
    const r = await deepseekRequest({
      model: apiModel,
      messages,
      stream: false,
      ...(modelConfig.thinking ? { thinking: modelConfig.thinking } : {}),
    }, { budgetMs: 120000, base44, userId });

    if (!r.ok) {
      const status = r.rateLimited ? (r.status || 429) : 502;
      const type = r.rateLimited ? 'rate_limit_error' : 'api_error';
      return Response.json({ type: 'error', error: { type, message: r.error || 'Upstream AI error' } }, { status });
    }

    const dsData = r.data;
    const choice = dsData.choices?.[0];
    const reply = choice?.message?.content || '';
    const usage = extractUsage(dsData.usage);
    const inputTokens = usage.cache_miss_tokens + usage.cache_hit_tokens;
    const outputTokens = usage.completion_tokens;
    const latencyMs = Date.now() - startTime;

    // ── Billing ──
    await chargeUsage(base44, userId, wallet, modelKey, usage, 'api', { latencyMs, description: `API request (messages) — ${modelKey}` });

    // ── Log ──
    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    await base44.asServiceRole.entities.ApiRequest.create({
      user_id: userId, api_key_id: keyRecord.id, request_id: requestId,
      endpoint: '/v1/messages', method: 'POST', model: modelKey,
      status_code: 200, latency_ms: latencyMs, source: 'api',
      client_ip: req.headers.get('x-forwarded-for') || '',
    });

    await base44.asServiceRole.entities.ApiKey.update(keyRecord.id, {
      last_used: new Date().toISOString(),
      request_count: (keyRecord.request_count || 0) + 1,
    });

    // ── Anthropic Messages response ──
    return Response.json({
      id: `msg_${Date.now()}`,
      type: 'message',
      role: 'assistant',
      model: modelKey,
      content: [{ type: 'text', text: reply }],
      stop_reason: choice?.finish_reason === 'stop' ? 'end_turn' : (choice?.finish_reason || 'end_turn'),
      stop_sequence: null,
      usage: { input_tokens: inputTokens, output_tokens: outputTokens },
    });
  } catch (error) {
    return Response.json({ type: 'error', error: { type: 'api_error', message: error.message } }, { status: 500 });
  }
}

export async function handleChatCompletion(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);

    // ── API-key authentication ──
    // Accept the key from Authorization: Bearer (OpenAI standard), api-key (Azure), or x-api-key (generic).
    const authHeader = req.headers.get('authorization') || '';
    let apiKey = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!apiKey) apiKey = (req.headers.get('api-key') || '').trim();
    if (!apiKey) apiKey = (req.headers.get('x-api-key') || '').trim();
    if (!apiKey) return Response.json({ error: 'Missing API key. Use the Authorization: Bearer <key> header.' }, { status: 401 });

    const hash = simpleHash(apiKey);
    const keyPage = await base44.asServiceRole.entities.ApiKey.filter(
      { key_hash: hash, status: 'active' },
      { limit: 1 }
    );
    const keyRecord = keyPage.items?.[0];
    if (!keyRecord) return Response.json({ error: 'Invalid or revoked API key.' }, { status: 401 });

    const userId = keyRecord.created_by_id;

    // ── Parse request body ──
    const body = await req.json().catch(() => ({}));
    let messages = body.messages;
    if (!Array.isArray(messages) || messages.length === 0) {
      return Response.json({ error: 'messages array is required' }, { status: 400 });
    }

    // Key's model takes precedence; body.model is a fallback.
    const modelKey = keyRecord.model || body.model || DEFAULT_MODEL;
    const apiModel = MODEL_API_MAP[modelKey] || MODEL_API_MAP[DEFAULT_MODEL];
    const modelConfig = DEEPSEEK_PRICING[modelKey] || DEEPSEEK_PRICING[DEFAULT_MODEL];
    const botId = keyRecord.bot_id || null;

    // ── Wallet balance check ──
    const wallet = await getWallet(base44, userId);
    if (!wallet || wallet.balance <= 0) {
      return Response.json({ error: 'insufficient_credits', message: 'This API key has no credits remaining.' }, { status: 402 });
    }

    try { await checkRpm(base44, userId); }
    catch (e: any) { return Response.json({ error: 'rate_limit', message: e.message, code: 'rate_limit' }, { status: 429 }); }

    // ── Bot: compile system prompt + knowledge ──
    if (botId) {
      const botPage = await base44.asServiceRole.entities.Bot.filter({ id: botId }, { limit: 1 });
      const botRecord = botPage.items?.[0];
      if (botRecord) {
        const compiledPrompt = compileBotPrompt(botRecord);
        const knowledge = formatKnowledge(botRecord.knowledge_docs || []);
        const systemContent = knowledge ? compiledPrompt + knowledge : compiledPrompt;
        if (messages.length > 0 && messages[0].role === 'system') {
          messages[0] = { role: 'system', content: systemContent };
        } else {
          messages = [{ role: 'system', content: systemContent }, ...messages];
        }
      }
    }

    // ── Call DeepSeek ──
    const dsApiKey = secrets.get('DEEPSEEK_API_KEY');
    if (!dsApiKey) return Response.json({ error: 'AI service not configured' }, { status: 503 });

    const startTime = Date.now();
    const r = await deepseekRequest({
      model: apiModel,
      messages,
      stream: false,
      ...(modelConfig.thinking ? { thinking: modelConfig.thinking } : {}),
    }, { budgetMs: 120000, base44, userId });

    if (!r.ok) {
      const status = r.rateLimited ? (r.status || 429) : 502;
      return Response.json({ error: r.error || 'Upstream AI error', code: r.rateLimited ? 'rate_limit' : 'upstream_error' }, { status });
    }

    const dsData = r.data;
    const choice = dsData.choices?.[0];
    const reply = choice?.message?.content || '';
    const usage = extractUsage(dsData.usage);
    const inputTokens = usage.cache_miss_tokens + usage.cache_hit_tokens;
    const outputTokens = usage.completion_tokens;
    const totalTokens = inputTokens + outputTokens;
    const latencyMs = Date.now() - startTime;

    // ── Billing: deduct credits (one shared function, same rates as chat) ──
    const { balance_cents: newBalance } = await chargeUsage(
      base44, userId, wallet, modelKey, usage, 'api', { latencyMs: latencyMs, description: `API request — ${modelKey}` },
    );

    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    await base44.asServiceRole.entities.ApiRequest.create({
      user_id: userId,
      api_key_id: keyRecord.id,
      request_id: requestId,
      endpoint: '/v1/chat/completions',
      method: 'POST',
      model: modelKey,
      status_code: 200,
      latency_ms: latencyMs,
      source: 'api',
      client_ip: req.headers.get('x-forwarded-for') || '',
    });

    // ── Update key stats (post-response) ──
    await base44.asServiceRole.entities.ApiKey.update(keyRecord.id, {
      last_used: new Date().toISOString(),
      request_count: (keyRecord.request_count || 0) + 1,
    });

    // ── OpenAI-compatible response ──
    return Response.json({
      id: `chatcmpl-${Date.now()}`,
      object: 'chat.completion',
      created: Math.floor(Date.now() / 1000),
      model: modelKey,
      choices: [{
        index: 0,
        message: { role: 'assistant', content: reply },
        finish_reason: choice?.finish_reason || 'stop',
      }],
      usage: {
        prompt_tokens: inputTokens,
        completion_tokens: outputTokens,
        total_tokens: totalTokens,
      },
      balance_cents: newBalance,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}