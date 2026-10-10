import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import {
  DEFAULT_MODEL, MODEL_API_MAP, DEEPSEEK_PRICING,
  calcProviderCostUsd, calcCustomerChargeCents,
} from '../../shared/billing.ts';
import { compileBotPrompt, formatKnowledge } from '../../shared/botUtils.ts';

// Same hash as the frontend ApiKeys page — used to look up keys without storing the raw key.
function simpleHash(key) {
  let h = 0;
  for (let i = 0; i < key.length; i++) { h = ((h << 5) - h) + key.charCodeAt(i); h |= 0; }
  return `hash_${Math.abs(h).toString(16)}`;
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);

    // ── API-key authentication ──
    const authHeader = req.headers.get('authorization') || '';
    const apiKey = authHeader.replace(/^Bearer\s+/i, '').trim();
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
    const walletPage = await base44.asServiceRole.entities.Wallet.filter({ user_id: userId }, { limit: 1 });
    const wallet = walletPage.items?.[0];
    if (!wallet || wallet.balance <= 0) {
      return Response.json({ error: 'insufficient_credits', message: 'This API key has no credits remaining.' }, { status: 402 });
    }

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
    const dsRes = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${dsApiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: apiModel,
        messages,
        stream: false,
        ...(modelConfig.thinking ? { thinking: modelConfig.thinking } : {}),
      }),
      signal: AbortSignal.timeout(120000),
    });

    if (!dsRes.ok) {
      const errText = await dsRes.text();
      return Response.json({ error: 'Upstream AI error', details: errText }, { status: 502 });
    }

    const dsData = await dsRes.json();
    const choice = dsData.choices?.[0];
    const reply = choice?.message?.content || '';
    const inputTokens = dsData.usage?.prompt_tokens || 0;
    const outputTokens = dsData.usage?.completion_tokens || 0;
    const totalTokens = inputTokens + outputTokens;
    const latencyMs = Date.now() - startTime;

    // ── Billing: deduct credits ──
    const providerCostUsd = calcProviderCostUsd(modelKey, inputTokens, outputTokens);
    const customerChargeCents = calcCustomerChargeCents(modelKey, inputTokens, outputTokens);
    const deductAmount = Math.min(customerChargeCents, wallet.balance);
    const newBalance = wallet.balance - deductAmount;

    await base44.asServiceRole.entities.Wallet.update(wallet.id, {
      balance: newBalance,
      total_spent: (wallet.total_spent || 0) + deductAmount,
    });

    await base44.asServiceRole.entities.Transaction.create({
      user_id: userId,
      amount: -deductAmount,
      type: 'usage_deduction',
      status: 'completed',
      description: `API request — ${modelKey}`,
      provider: 'deepseek',
      balance_after: newBalance,
      metadata: { model: modelKey, input_tokens: inputTokens, output_tokens: outputTokens, source: 'api' },
    });

    await base44.asServiceRole.entities.UsageRecord.create({
      user_id: userId,
      source: 'api',
      api_key_id: keyRecord.id,
      model: modelKey,
      provider: 'deepseek',
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: totalTokens,
      provider_cost_cents: Math.round(providerCostUsd * 100),
      customer_charge_cents: deductAmount,
      status: 'success',
      latency_ms: latencyMs,
    });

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