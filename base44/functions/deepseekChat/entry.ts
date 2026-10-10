import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import {
  DEFAULT_MODEL, MODEL_API_MAP, DEEPSEEK_PRICING, calcProviderCostUsd, calcCustomerChargeCents,
} from '../../shared/billing.ts';

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    const messages = body.messages;
    const modelKey = body.model || DEFAULT_MODEL;

    if (!Array.isArray(messages) || messages.length === 0) {
      return Response.json({ error: 'No messages provided' }, { status: 400 });
    }

    const apiModel = MODEL_API_MAP[modelKey] || MODEL_API_MAP[DEFAULT_MODEL];
    const modelConfig = DEEPSEEK_PRICING[modelKey] || DEEPSEEK_PRICING[DEFAULT_MODEL];

    // --- Get user's wallet (service role — wallet writes are admin-only) ---
    const walletPage = await base44.asServiceRole.entities.Wallet.filter(
      { user_id: user.id },
      { limit: 1 }
    );
    const wallet = walletPage.items?.[0];

    if (!wallet || wallet.balance <= 0) {
      return Response.json({
        error: 'insufficient_credits',
        message: 'You need credits to chat. Visit the billing page to add credits.',
        balance_cents: wallet?.balance || 0,
      }, { status: 402 });
    }

    // --- Call DeepSeek API ---
    const apiKey = secrets.get('DEEPSEEK_API_KEY');
    if (!apiKey) {
      return Response.json({ error: 'DeepSeek API key not configured' }, { status: 503 });
    }

    const startTime = Date.now();
    const dsRes = await fetch('https://api.deepseek.com/chat/completions', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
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
      return Response.json({ error: 'DeepSeek API error', details: errText }, { status: 502 });
    }

    const dsData = await dsRes.json();
    const reply = dsData.choices?.[0]?.message?.content || '';
    const inputTokens = dsData.usage?.prompt_tokens || 0;
    const outputTokens = dsData.usage?.completion_tokens || 0;
    const latencyMs = Date.now() - startTime;

    // --- Calculate costs ---
    const providerCostUsd = calcProviderCostUsd(modelKey, inputTokens, outputTokens);
    const customerChargeCents = calcCustomerChargeCents(modelKey, inputTokens, outputTokens);

    // --- Deduct credits (clamp at 0 to prevent negative balances) ---
    const deductAmount = Math.min(customerChargeCents, wallet.balance);
    const newBalance = wallet.balance - deductAmount;

    await base44.asServiceRole.entities.Wallet.update(wallet.id, {
      balance: newBalance,
      total_spent: (wallet.total_spent || 0) + deductAmount,
    });

    // --- Record transaction (service role — create is admin-only) ---
    await base44.asServiceRole.entities.Transaction.create({
      user_id: user.id,
      amount: -deductAmount,
      type: 'usage_deduction',
      status: 'completed',
      description: `DeepSeek ${modelKey} — ${inputTokens} in / ${outputTokens} out tokens`,
      provider: 'deepseek',
      balance_after: newBalance,
      metadata: { model: modelKey, input_tokens: inputTokens, output_tokens: outputTokens },
    });

    // --- Record usage (service role — create is admin-only) ---
    await base44.asServiceRole.entities.UsageRecord.create({
      user_id: user.id,
      source: 'chat',
      model: modelKey,
      provider: 'deepseek',
      input_tokens: inputTokens,
      output_tokens: outputTokens,
      total_tokens: inputTokens + outputTokens,
      provider_cost_cents: Math.round(providerCostUsd * 100),
      customer_charge_cents: deductAmount,
      status: 'success',
      latency_ms: latencyMs,
    });

    return Response.json({
      reply,
      usage: {
        model: modelKey,
        input_tokens: inputTokens,
        output_tokens: outputTokens,
        total_tokens: inputTokens + outputTokens,
      },
      cost: {
        provider_cost_usd: providerCostUsd,
        customer_charge_cents: deductAmount,
        credits: deductAmount / 100,
      },
      balance_cents: newBalance,
    });
  } catch (error) {
    return Response.json({ error: error.message }, { status: 500 });
  }
}