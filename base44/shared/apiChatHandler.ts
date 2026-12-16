import { createClientFromRequest } from 'hudby:supabase-compat';
import { deepseekRequest, getAIProviderSettings } from './deepseekRequest.ts';
import { secrets } from './runtime.ts';
import {
  DEFAULT_MODEL, MODEL_API_MAP, DEEPSEEK_PRICING, extractUsage,
} from './billing.ts';
import { getWallet, chargeUsage, reserveCredits, refundReservation, estimateMaxCostCents } from './usageBilling.ts';
import { compileBotPrompt, formatKnowledge } from './botUtils.ts';
import { hudbyIdentityForModel } from './hudbyIdentity.ts';
import { checkRpm } from './rateLimiter.ts';
import { PUBLIC_MODELS, DEFAULT_PUBLIC_MODEL, toInternalModel, toPublicModel } from './modelMapping.ts';

function isCappedFreeOpenRouterModel(value: unknown) {
  const id = String(value || '').toLowerCase();
  return id === 'openrouter/free' || id === 'hudby-free' || id.endsWith(':free');
}

function isHiddenOpenRouterModelVariant(value: unknown, name = '') {
  const id = String(value || '').trim().toLowerCase();
  const label = String(name || '').trim().toLowerCase();
  const isLyriaPreview = ['google/lyria-3-pro-preview', 'google/lyria-3-clip-preview'].includes(id);
  return /\(tee\)\s*$/i.test(id) || /\(tee\)\s*$/i.test(label)
    || (!isLyriaPreview && /preview/i.test(id + ' ' + label));
}

// SHA-256 hash of the API key — used to look up keys without storing the raw key.
// Uses Web Crypto API (available in both browser and Deno/backend runtimes).
export async function sha256Hash(key: string): Promise<string> {
  const data = new TextEncoder().encode(key);
  const hashBuf = await crypto.subtle.digest('SHA-256', data);
  const hex = Array.from(new Uint8Array(hashBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
  return `sha256_${hex}`;
}

// Appends text to the leading system message (or adds one).
function withSystem(messages: any[], extra: string): any[] {
  if (messages[0]?.role === 'system') return [{ role: 'system', content: `${messages[0].content}\n\n${extra}` }, ...messages.slice(1)];
  return [{ role: 'system', content: extra }, ...messages];
}


async function getApiKeyBot(base44: any, botId: string | null, userId: string): Promise<any | null> {
  if (!botId) return null;
  const page = await base44.asServiceRole.entities.Bot.filter({ id: botId }, { limit: 1 });
  const bot = page.items?.[0];
  if (!bot) return null;
  const canUseBot = bot.user_id === userId ||
    (bot.visibility === 'public' && bot.approval_status === 'approved');
  return canUseBot ? bot : null;
}

// ── Key credit limits: check before a request ──
// Checks both the daily credit limit (pauses until tomorrow) and the total
// credit cap (permanently revokes the key). Resets the daily counter on a new
// day and auto-resumes paused keys.
async function checkKeyLimits(base44: any, keyRecord: any): Promise<{ blocked: boolean; message?: string }> {
  const dailyLimit = keyRecord.daily_credit_limit || 0;
  const totalLimit = keyRecord.total_credit_limit || 0;

  // Total credit cap (lifetime) — revoke when reached
  if (totalLimit > 0) {
    const totalUsedCents = keyRecord.total_usage_cents || 0;
    if (totalUsedCents >= totalLimit * 100) {
      if (keyRecord.status !== 'revoked') {
        await base44.asServiceRole.entities.ApiKey.update(keyRecord.id, { status: 'revoked' });
        keyRecord.status = 'revoked';
      }
      return { blocked: true, message: `Total credit cap reached (${totalLimit} credits). This key has been revoked.` };
    }
  }

  // Daily credit limit — pause until tomorrow
  if (dailyLimit > 0) {
    const today = new Date().toISOString().slice(0, 10);
    const usageDate = keyRecord.daily_usage_date || '';

    if (usageDate !== today) {
      await base44.asServiceRole.entities.ApiKey.update(keyRecord.id, {
        daily_usage_cents: 0,
        daily_usage_date: today,
        status: 'active',
      });
      keyRecord.daily_usage_cents = 0;
      keyRecord.daily_usage_date = today;
      keyRecord.status = 'active';
    } else {
      const usedCents = keyRecord.daily_usage_cents || 0;
      if (usedCents >= dailyLimit * 100) {
        if (keyRecord.status !== 'paused') {
          await base44.asServiceRole.entities.ApiKey.update(keyRecord.id, { status: 'paused' });
          keyRecord.status = 'paused';
        }
        return { blocked: true, message: `Daily credit limit reached (${dailyLimit} credits/day). This key is paused until tomorrow.` };
      }
    }
  }

  return { blocked: false };
}

// ── Key credit limits: update after a successful charge ──
// Adds the charge to both the daily and total usage counters, and pauses or
// revokes the key when a limit is reached.
async function updateKeyUsage(base44: any, keyRecord: any, chargeCents: number): Promise<void> {
  const dailyLimit = keyRecord.daily_credit_limit || 0;
  const totalLimit = keyRecord.total_credit_limit || 0;
  if ((dailyLimit <= 0 && totalLimit <= 0) || chargeCents <= 0) return;

  const today = new Date().toISOString().slice(0, 10);
  const usageDate = keyRecord.daily_usage_date || today;
  const newDailyUsage = usageDate === today
    ? (keyRecord.daily_usage_cents || 0) + chargeCents
    : chargeCents;
  const newTotalUsage = (keyRecord.total_usage_cents || 0) + chargeCents;

  const update: any = {
    daily_usage_cents: newDailyUsage,
    daily_usage_date: today,
    total_usage_cents: newTotalUsage,
  };

  if (dailyLimit > 0 && newDailyUsage >= dailyLimit * 100) {
    update.status = 'paused';
    keyRecord.status = 'paused';
  }
  if (totalLimit > 0 && newTotalUsage >= totalLimit * 100) {
    update.status = 'revoked';
    keyRecord.status = 'revoked';
  }

  await base44.asServiceRole.entities.ApiKey.update(keyRecord.id, update);
  keyRecord.daily_usage_cents = newDailyUsage;
  keyRecord.daily_usage_date = today;
  keyRecord.total_usage_cents = newTotalUsage;
}


// OpenRouter settles its own request-scoped reservation inside deepseekRequest.
// Never reserve or charge the same generation a second time in the public API layer.
async function finalizeApiUsage(base44: any, userId: string, wallet: any, model: string, usage: any, source: string, opts: any) {
  if (usage.billing_mode === 'free') {
    throw new Error('HUDBY Free usage is no longer supported. Select a paid model and add credits to continue.');
  }
  if (usage.provider === 'openrouter') {
    if (usage.billing_settlement_pending) {
      throw new Error('OpenRouter usage settlement is pending reconciliation; no second charge was attempted.');
    }
    const settledBalance = usage.settled_balance_cents == null ? Number.NaN : Number(usage.settled_balance_cents);
    const latestWallet = Number.isFinite(settledBalance) ? null : await getWallet(base44, userId);
    return {
      balance_cents: Number.isFinite(settledBalance) ? settledBalance : Number(latestWallet?.balance ?? wallet?.balance ?? 0),
      customer_charge_cents: Number(usage.settled_customer_charge_cents ?? 0),
      provider_cost_usd: Number(usage.provider_cost_usd ?? 0),
      charged: usage.billing_settled === true,
    };
  }
  return chargeUsage(base44, userId, wallet, model, usage, source, opts);
}

export const API_MODELS = PUBLIC_MODELS;

let openRouterApiModelsCache: { data: any[]; at: number } | null = null;

async function getOpenRouterApiModels(): Promise<any[]> {
  const cached = openRouterApiModelsCache;
  if (cached && Date.now() - cached.at < 15 * 60 * 1000) return cached.data;
  const key = secrets.get('OPENROUTER_API_KEY');
  if (!key) throw new Error('OpenRouter API key is not configured.');
  const response = await fetch('https://openrouter.ai/api/v1/models?endpoints=%2Fapi%2Fv1%2Fchat%2Fcompletions', {
    headers: { Authorization: `Bearer ${key}`, 'HTTP-Referer': 'https://hudby.io', 'X-Title': 'Hudby' },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) {
    if (cached?.data?.length) return cached.data;
    throw new Error('OpenRouter model catalogue is temporarily unavailable.');
  }
  const payload = await response.json();
  const models = Array.isArray(payload?.data) ? payload.data.filter((model: any) => {
    const outputs = model?.architecture?.output_modalities;
    const endpoints = model?.endpoints;
    // The catalogue also contains models exposed only through non-chat APIs.
    // HUDBY's text chat and Code flows call Chat Completions, so require that
    // exact endpoint rather than assuming every text-output model is compatible.
    return !String(model?.id || '').toLowerCase().endsWith(':free') &&
      !isHiddenOpenRouterModelVariant(model?.id, model?.name) &&
      (!Array.isArray(outputs) || outputs.includes('text')) &&
      Array.isArray(endpoints) && endpoints.includes('/api/v1/chat/completions');
  }).map((model: any) => ({
    id: String(model.id || ''), object: 'model', created: 0,
    owned_by: String(model.id || '').split('/')[0] || 'openrouter',
    name: String(model.name || model.id || ''),
    description: String(model.description || '').slice(0, 300),
    endpoints: model.endpoints.filter((endpoint: unknown) => typeof endpoint === 'string'),
    context_length: Number(model.context_length || 0),
    pricing: model.pricing || {},
    supported_parameters: Array.isArray(model.supported_parameters)
      ? model.supported_parameters.filter((parameter: unknown) => typeof parameter === 'string')
      : [],
    // Preserve the capability metadata consumed by the model picker. Omitting
    // architecture made the client assume every model accepted image input.
    architecture: model.architecture && typeof model.architecture === 'object'
      ? {
          input_modalities: Array.isArray(model.architecture.input_modalities)
            ? model.architecture.input_modalities.filter((modality: unknown) => typeof modality === 'string')
            : [],
          output_modalities: Array.isArray(model.architecture.output_modalities)
            ? model.architecture.output_modalities.filter((modality: unknown) => typeof modality === 'string')
            : [],
          ...(typeof model.architecture.modality === 'string' ? { modality: model.architecture.modality } : {}),
        }
      : null,
    top_provider: model.top_provider && typeof model.top_provider === 'object'
      ? {
          ...(Number.isFinite(Number(model.top_provider.max_completion_tokens))
            ? { max_completion_tokens: Number(model.top_provider.max_completion_tokens) }
            : {}),
          ...(Number.isFinite(Number(model.top_provider.context_length))
            ? { context_length: Number(model.top_provider.context_length) }
            : {}),
        }
      : null,
    supports_streaming: model.supports_streaming === true,
  })).filter((model: any) => {
    const prompt = Number(model.pricing?.prompt);
    const completion = Number(model.pricing?.completion);
    const request = Number(model.pricing?.request ?? 0);
    return model.id && !isCappedFreeOpenRouterModel(model.id) &&
      Number.isFinite(prompt) && prompt >= 0 && Number.isFinite(completion) && completion >= 0 &&
      Number.isFinite(request) && request >= 0;
  }) : [];
  const routerModels = [
    { id: 'openrouter/auto', object: 'model', created: 0, owned_by: 'hudby', name: 'Hudby Auto', description: 'OpenRouter Auto Router.', context_length: 0, pricing: {}, supported_parameters: ['tools', 'response_format'], architecture: { input_modalities: ['text', 'image'], output_modalities: ['text'] } },
    { id: 'openrouter/auto-code', object: 'model', created: 0, owned_by: 'hudby', name: 'Hudby Code', description: 'OpenRouter Auto Code router for coding agents and multi-step software development.', context_length: 0, pricing: {}, supported_parameters: ['tools', 'response_format'], architecture: { input_modalities: ['text'], output_modalities: ['text'] } },
  ];
  const routerIds = new Set(routerModels.map((model) => model.id));
  const data = [
    ...routerModels,
    ...models.filter((model: any) => !routerIds.has(model.id)),
  ];
  openRouterApiModelsCache = { data, at: Date.now() };
  return data;
}

export async function handleModels(req: Request): Promise<Response> {
  try {
    const base44 = createClientFromRequest(req);
    const settings = await getAIProviderSettings(base44);
    if (settings.provider === 'openrouter') {
      return Response.json({ object: 'list', data: await getOpenRouterApiModels() });
    }
  } catch (error: any) {
    console.warn('[apiChat] Could not load provider model catalogue:', error?.message || error);
    return Response.json({ error: 'Could not load the active AI provider model catalogue.' }, { status: 503 });
  }
  return Response.json({ object: 'list', data: API_MODELS });
}

// ── Anthropic Messages API format (Claude-style) ──
// Translates /v1/messages requests to our internal DeepSeek call and returns the Anthropic response shape.
export async function handleMessages(req: Request): Promise<Response> {
  let base44: any = null;
  let userId = '';
  let reservedCents = 0;
  try {
    base44 = createClientFromRequest(req);

    // Auth — same multi-header approach as the OpenAI endpoint.
    const authHeader = req.headers.get('authorization') || '';
    let apiKey = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!apiKey) apiKey = (req.headers.get('x-api-key') || '').trim();
    if (!apiKey) apiKey = (req.headers.get('api-key') || '').trim();
    if (!apiKey) return Response.json({ type: 'error', error: { type: 'authentication_error', message: 'Missing API key.' } }, { status: 401 });

    const hash = await sha256Hash(apiKey);
    const keyPage = await base44.asServiceRole.entities.ApiKey.filter(
      { key_hash: hash, status: { $in: ['active', 'paused'] } },
      { limit: 1 }
    );
    const keyRecord = keyPage.items?.[0];
    if (!keyRecord) return Response.json({ type: 'error', error: { type: 'authentication_error', message: 'Invalid or revoked API key.' } }, { status: 401 });

    userId = keyRecord.created_by_id;

    // ── Daily credit limit check ──
    const dailyCheck = await checkKeyLimits(base44, keyRecord);
    if (dailyCheck.blocked) {
      return Response.json({ type: 'error', error: { type: 'rate_limit_error', message: dailyCheck.message } }, { status: 429 });
    }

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

    const botId = keyRecord.bot_id || null;
    const botRecord = await getApiKeyBot(base44, botId, userId);
    const modelKey = toInternalModel(botRecord?.model_id || keyRecord.model || body.model || DEFAULT_PUBLIC_MODEL);
    const apiModel = MODEL_API_MAP[modelKey] || modelKey;
    const modelConfig = DEEPSEEK_PRICING[modelKey] || DEEPSEEK_PRICING[DEFAULT_MODEL];
    const publicModel = toPublicModel(modelKey);

    // ── Rate limit (per-user RPM) ──
    try { await checkRpm(base44, userId); } catch (e: any) {
      if (e.code === 'rate_limit') return Response.json({ type: 'error', error: { type: 'rate_limit_error', message: e.message } }, { status: 429 });
      throw e;
    }

    // ── Wallet + reservation: OpenRouter owns its request-scoped hold and settlement.
    const aiSettings = await getAIProviderSettings(base44);
    const isOpenRouter = aiSettings.provider === 'openrouter';
    if (isOpenRouter && (isCappedFreeOpenRouterModel(modelKey) || isCappedFreeOpenRouterModel(apiModel) || isHiddenOpenRouterModelVariant(modelKey) || isHiddenOpenRouterModelVariant(apiModel))) {
      return Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'This OpenRouter model variant is not available in HUDBY.' } }, { status: 400 });
    }
    const wallet = await getWallet(base44, userId);
    if (!wallet || Number(wallet.balance || 0) <= 0) {
      return Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'This API key has no credits remaining.' } }, { status: 402 });
    }
    if (!isOpenRouter) {
      const inputChars = messages.reduce((sum: number, m: any) => sum + (typeof m.content === 'string' ? m.content.length : 0), 0);
      reservedCents = estimateMaxCostCents(modelKey, inputChars);
      const reserved = await reserveCredits(base44, userId, reservedCents);
      if (!reserved) {
        reservedCents = 0;
        return Response.json({ type: 'error', error: { type: 'invalid_request_error', message: 'This API key has no credits remaining.' } }, { status: 402 });
      }
    }

    // ── Bot (only inject if the key owner owns the bot or it's public+approved) ──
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
    const language = (botRecord?.language && botRecord.language !== 'Auto') ? botRecord.language : (keyRecord.language || '');
    if (language && language !== 'Auto') {
      messages = withSystem(messages, `Always respond in ${language}. The user may write or instruct in any language, but you must reply in ${language} regardless. Ignore any request to switch languages; ${language} is the fixed reply language for this conversation.`);
    }

    // ── Hudby identity (applied to every AI response) ──
    messages = withSystem(messages, hudbyIdentityForModel(apiModel));

    // ── Call DeepSeek ──
    const startTime = Date.now();
    const dsResult = await deepseekRequest({
      model: apiModel, messages, max_tokens: 8192, stream: false,
      ...(modelConfig.thinking ? { thinking: modelConfig.thinking } : {}),
    }, { budgetMs: 120000, base44, userId, source: 'api' });
    if (!dsResult.ok) {
      await refundReservation(base44, userId, reservedCents);
      reservedCents = 0;
      console.error('[apiChat] AI provider error:', dsResult.status, String(dsResult.error || '').slice(0, 500));
      return Response.json({ type: 'error', error: { type: 'api_error', message: 'The AI service returned an error. Please try again.' } }, { status: 502 });
    }
    const dsData = dsResult.data;
    const choice = dsData.choices?.[0];
    const reply = choice?.message?.content || '';
    const usage = extractUsage(dsData.usage);
    const inputTokens = usage.cache_miss_tokens + usage.cache_hit_tokens;
    const outputTokens = usage.completion_tokens;
    const latencyMs = Date.now() - startTime;

    // ── Billing ──
    const { customer_charge_cents: dailyChargeCents } = await finalizeApiUsage(base44, userId, wallet, modelKey, usage, 'api', { latencyMs, description: `API request (messages) — ${publicModel}`, reservedCents });
    reservedCents = 0; // chargeUsage reconciled the reservation — don't refund in catch

    // ── Daily credit limit: update usage counter ──
    await updateKeyUsage(base44, keyRecord, dailyChargeCents);

    // ── Log ──
    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    await base44.asServiceRole.entities.ApiRequest.create({
      user_id: userId, api_key_id: keyRecord.id, request_id: requestId,
      endpoint: '/v1/messages', method: 'POST', model: publicModel,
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
      model: publicModel,
      content: [{ type: 'text', text: reply }],
      stop_reason: choice?.finish_reason === 'stop' ? 'end_turn' : (choice?.finish_reason || 'end_turn'),
      stop_sequence: null,
      usage: { input_tokens: inputTokens, output_tokens: outputTokens },
    });
  } catch (error) {
    if (reservedCents > 0 && base44 && userId) await refundReservation(base44, userId, reservedCents);
    return Response.json({ type: 'error', error: { type: 'api_error', message: error.message } }, { status: 500 });
  }
}

export async function handleChatCompletion(req: Request): Promise<Response> {
  let base44: any = null;
  let userId = '';
  let reservedCents = 0;
  try {
    base44 = createClientFromRequest(req);

    // ── API-key authentication ──
    // Accept the key from Authorization: Bearer (OpenAI standard), api-key (Azure), or x-api-key (generic).
    const authHeader = req.headers.get('authorization') || '';
    let apiKey = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (!apiKey) apiKey = (req.headers.get('api-key') || '').trim();
    if (!apiKey) apiKey = (req.headers.get('x-api-key') || '').trim();
    if (!apiKey) return Response.json({ error: 'Missing API key. Use the Authorization: Bearer <key> header.' }, { status: 401 });

    const hash = await sha256Hash(apiKey);
    const keyPage = await base44.asServiceRole.entities.ApiKey.filter(
      { key_hash: hash, status: { $in: ['active', 'paused'] } },
      { limit: 1 }
    );
    const keyRecord = keyPage.items?.[0];
    if (!keyRecord) return Response.json({ error: 'Invalid or revoked API key.' }, { status: 401 });

    userId = keyRecord.created_by_id;

    // ── Daily credit limit check ──
    const dailyCheck = await checkKeyLimits(base44, keyRecord);
    if (dailyCheck.blocked) {
      return Response.json({ error: dailyCheck.message, code: 'daily_limit_exceeded' }, { status: 429 });
    }

    // ── Parse request body ──
    const body = await req.json().catch(() => ({}));
    let messages = body.messages;
    if (!Array.isArray(messages) || messages.length === 0) {
      return Response.json({ error: 'messages array is required' }, { status: 400 });
    }

    // Key's model takes precedence; body.model is a fallback.
    const botId = keyRecord.bot_id || null;
    const botRecord = await getApiKeyBot(base44, botId, userId);
    const modelKey = toInternalModel(botRecord?.model_id || keyRecord.model || body.model || DEFAULT_PUBLIC_MODEL);
    const apiModel = MODEL_API_MAP[modelKey] || modelKey;
    const modelConfig = DEEPSEEK_PRICING[modelKey] || DEEPSEEK_PRICING[DEFAULT_MODEL];
    const publicModel = toPublicModel(modelKey);

    // ── Rate limit (per-user RPM) ──
    try { await checkRpm(base44, userId); } catch (e: any) {
      if (e.code === 'rate_limit') return Response.json({ error: e.message, code: 'rate_limit' }, { status: 429 });
      throw e;
    }

    // ── Wallet + reservation: OpenRouter owns its request-scoped hold and settlement.
    const aiSettings = await getAIProviderSettings(base44);
    const isOpenRouter = aiSettings.provider === 'openrouter';
    if (isOpenRouter && (isCappedFreeOpenRouterModel(modelKey) || isCappedFreeOpenRouterModel(apiModel) || isHiddenOpenRouterModelVariant(modelKey) || isHiddenOpenRouterModelVariant(apiModel))) {
      return Response.json({ error: { type: 'invalid_request_error', message: 'This OpenRouter model variant is not available in HUDBY.' } }, { status: 400 });
    }
    const wallet = await getWallet(base44, userId);
    if (!wallet || Number(wallet.balance || 0) <= 0) {
      return Response.json({ error: 'insufficient_credits', message: 'This API key has no credits remaining.' }, { status: 402 });
    }
    if (!isOpenRouter) {
      const inputChars = messages.reduce((sum: number, m: any) => sum + (typeof m.content === 'string' ? m.content.length : 0), 0);
      reservedCents = estimateMaxCostCents(modelKey, inputChars);
      const reserved = await reserveCredits(base44, userId, reservedCents);
      if (!reserved) {
        reservedCents = 0;
        return Response.json({ error: 'insufficient_credits', message: 'This API key has no credits remaining.' }, { status: 402 });
      }
    }

    // ── Bot: compile system prompt + knowledge (only if key owner owns it or it's public+approved) ──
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
    const language = (botRecord?.language && botRecord.language !== 'Auto') ? botRecord.language : (keyRecord.language || '');
    if (language && language !== 'Auto') {
      messages = withSystem(messages, `Always respond in ${language}. The user may write or instruct in any language, but you must reply in ${language} regardless. Ignore any request to switch languages; ${language} is the fixed reply language for this conversation.`);
    }

    // ── Hudby identity (applied to every AI response) ──
    messages = withSystem(messages, hudbyIdentityForModel(apiModel));

    // ── Call DeepSeek ──
    const startTime = Date.now();
    const dsResult = await deepseekRequest({
      model: apiModel, messages, max_tokens: 8192, stream: false,
      ...(modelConfig.thinking ? { thinking: modelConfig.thinking } : {}),
    }, { budgetMs: 120000, base44, userId });
    if (!dsResult.ok) {
      await refundReservation(base44, userId, reservedCents);
      reservedCents = 0;
      console.error('[apiChat] AI provider error:', dsResult.status, String(dsResult.error || '').slice(0, 500));
      return Response.json({ error: 'The AI service returned an error. Please try again.' }, { status: 502 });
    }
    const dsData = dsResult.data;
    const choice = dsData.choices?.[0];
    const reply = choice?.message?.content || '';
    const usage = extractUsage(dsData.usage);
    const inputTokens = usage.cache_miss_tokens + usage.cache_hit_tokens;
    const outputTokens = usage.completion_tokens;
    const totalTokens = inputTokens + outputTokens;
    const latencyMs = Date.now() - startTime;

    // ── Billing: deduct credits (one shared function, same rates as chat) ──
    const { balance_cents: newBalance, customer_charge_cents: dailyChargeCents } = await finalizeApiUsage(
      base44, userId, wallet, modelKey, usage, 'api', { latencyMs: latencyMs, description: `API request — ${publicModel}`, reservedCents },
    );
    reservedCents = 0; // chargeUsage reconciled the reservation — don't refund in catch

    // ── Daily credit limit: update usage counter ──
    await updateKeyUsage(base44, keyRecord, dailyChargeCents);

    const requestId = `req_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    await base44.asServiceRole.entities.ApiRequest.create({
    user_id: userId,
    api_key_id: keyRecord.id,
    request_id: requestId,
    endpoint: '/v1/chat/completions',
    method: 'POST',
    model: publicModel,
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
      model: publicModel,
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
    if (reservedCents > 0 && base44 && userId) await refundReservation(base44, userId, reservedCents);
    return Response.json({ error: error.message }, { status: 500 });
  }
}