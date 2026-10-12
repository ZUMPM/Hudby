import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import {
  DEFAULT_MODEL, MODEL_API_MAP, DEEPSEEK_PRICING, extractUsage, addUsage, type TokenUsage,
} from '../../shared/billing.ts';
import { getWallet, chargeUsage } from '../../shared/usageBilling.ts';
import { mcpCallTool } from '../../shared/mcpClient.ts';
import { getCredentials, refreshTokenIfNeeded, buildConnectorTools, resolveMentionedConnectors } from '../../shared/deepseekTools.ts';
import { compileBotPrompt, formatKnowledge } from '../../shared/botUtils.ts';

async function fetchUrlText(url) {
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000), redirect: "follow" });
    if (!res.ok) return null;
    let html = await res.text();
    html = html
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<nav[\s\S]*?<\/nav>/gi, " ")
      .replace(/<footer[\s\S]*?<\/footer>/gi, " ");
    const text = html
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\s+/g, " ")
      .trim();
    return text.slice(0, 3000);
  } catch { return null; }
}

export default async function(req) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await req.json();
    let messages = body.messages;
    const modelKey = body.model || DEFAULT_MODEL;
    const botId = body.bot_id || null;
    const botConfig = body.bot_config || null;
    const isPreview = !!body.is_preview;
    const conversationId = body.conversation_id || null;

    if (!Array.isArray(messages) || messages.length === 0) {
      return Response.json({ error: 'No messages provided' }, { status: 400 });
    }

    const apiModel = MODEL_API_MAP[modelKey] || MODEL_API_MAP[DEFAULT_MODEL];
    const modelConfig = DEEPSEEK_PRICING[modelKey] || DEEPSEEK_PRICING[DEFAULT_MODEL];

    // --- Get user's wallet ---
    const wallet = await getWallet(base44, user.id);
    if (!wallet || wallet.balance <= 0) {
      return Response.json({
        error: 'insufficient_credits',
        message: 'You need credits to chat. Visit the billing page to add credits.',
        balance_cents: wallet?.balance || 0,
      }, { status: 402 });
    }

    // --- Bot: compile system prompt + knowledge ---
    let botRecord = null;
    if (botId) {
      const botPage = await base44.asServiceRole.entities.Bot.filter({ id: botId }, { limit: 1 });
      botRecord = botPage.items?.[0];
      if (!botRecord) return Response.json({ error: 'Bot not found' }, { status: 404 });
      if (botRecord.visibility !== 'public' && botRecord.user_id !== user.id) {
        return Response.json({ error: 'Bot not found' }, { status: 404 });
      }
    }
    const effectiveBot = botRecord || botConfig;
    if (effectiveBot) {
      const compiledPrompt = compileBotPrompt(effectiveBot);
      const knowledge = formatKnowledge(effectiveBot.knowledge_docs || []);
      const systemContent = knowledge ? compiledPrompt + knowledge : compiledPrompt;
      if (messages.length > 0 && messages[0].role === 'system') {
        messages[0] = { role: 'system', content: systemContent };
      } else {
        messages = [{ role: 'system', content: systemContent }, ...messages];
      }
    }

    // --- Reference URLs: fetch content and inject into the system prompt ---
    const refUrls = Array.isArray(body.reference_urls) ? body.reference_urls.slice(0, 5) : [];
    if (refUrls.length) {
      const docs = await Promise.all(refUrls.map(fetchUrlText));
      const valid = refUrls.map((u, i) => (docs[i] ? `## ${u}\n${docs[i]}` : null)).filter(Boolean);
      if (valid.length) {
        const refBlock = `\n\nReference documentation provided by the user (use this as context for the conversation):\n\n${valid.join("\n\n")}`;
        if (messages.length > 0 && messages[0].role === "system") {
          messages[0] = { role: "system", content: messages[0].content + refBlock };
        } else {
          messages = [{ role: "system", content: refBlock.trim() }, ...messages];
        }
      }
    }

    const apiKey = secrets.get('DEEPSEEK_API_KEY');
    if (!apiKey) return Response.json({ error: 'DeepSeek API key not configured' }, { status: 503 });

    // --- Fetch connected connectors and build tools array ---
    let activeIds = Array.isArray(body.active_connectors) ? body.active_connectors : null;
    const mentionedIds = await resolveMentionedConnectors(base44, user.id, messages);
    if (mentionedIds.length) {
      activeIds = activeIds ? [...new Set([...activeIds, ...mentionedIds])] : mentionedIds;
    }
    const { dsTools, toolMap, context } = await buildConnectorTools(base44, user.id, activeIds);
    if (context) {
      if (messages.length > 0 && messages[0].role === 'system') {
        messages[0] = { role: 'system', content: messages[0].content + '\n\n' + context };
      } else {
        messages = [{ role: 'system', content: context }, ...messages];
      }
    }

    // --- Call DeepSeek API (graceful fallback: if the tools payload is rejected, retry once without tools) ---
    const startTime = Date.now();
    let toolsDisabled = false;
    async function callDS(msgs, useTools) {
      const effTools = useTools && !toolsDisabled ? dsTools : [];
      const res = await fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: apiModel,
          messages: msgs,
          stream: false,
          max_tokens: 8192,
          ...(effTools.length > 0 ? { tools: effTools } : {}),
          ...(modelConfig.thinking ? { thinking: modelConfig.thinking } : {}),
        }),
        signal: AbortSignal.timeout(120000),
      });
      if (!res.ok) {
        const errText = await res.text();
        if (useTools && !toolsDisabled && effTools.length > 0) {
          toolsDisabled = true;
          return callDS(msgs, false);
        }
        return { ok: false, errText };
      }
      return { ok: true, data: await res.json() };
    }

    let r = await callDS(messages, true);
    if (!r.ok) return Response.json({ error: 'DeepSeek API error', details: r.errText }, { status: 502 });
    let dsData = r.data;
    let choice = dsData.choices?.[0];
    let totalUsage: TokenUsage = extractUsage(dsData.usage);

    // --- Handle tool calls (loop for approve_all; return for ask) ---
    let toolCallDepth = 0;
    while (choice?.message?.tool_calls?.length > 0 && toolCallDepth < 5) {
      toolCallDepth++;
      const toolCall = choice.message.tool_calls[0];
      const toolInfo = toolMap[toolCall.function.name];

      if (!toolInfo) {
        // Unknown tool — tell the AI
        messages = [...messages, choice.message, {
          role: 'tool',
          tool_call_id: toolCall.id,
          content: 'Error: Unknown tool.',
        }];
      } else if (toolInfo.permission_mode === 'approve_all') {
        // Execute the tool automatically
        let cred = await getCredentials(base44, toolInfo.connection_id);
        if (!cred) {
          messages = [...messages, choice.message, {
            role: 'tool', tool_call_id: toolCall.id, content: 'Error: Credentials not found.',
          }];
        } else {
          cred = await refreshTokenIfNeeded(base44, cred);
          const authHeader = cred.auth_header || `Bearer ${cred.access_token}`;
          let args = {};
          try { args = JSON.parse(toolCall.function.arguments || '{}'); } catch {}
          try {
            const result = await mcpCallTool(toolInfo.server_url, '', toolInfo.tool_name, args, authHeader);
            const resultStr = typeof result === 'string' ? result : JSON.stringify(result);
            messages = [...messages, choice.message, {
              role: 'tool', tool_call_id: toolCall.id, content: resultStr.slice(0, 8000),
            }];
          } catch (e) {
            messages = [...messages, choice.message, {
              role: 'tool', tool_call_id: toolCall.id, content: `Error: ${e.message}`,
            }];
          }
        }
      } else {
        // Ask mode — return approval request to frontend
        let args = {};
        try { args = JSON.parse(toolCall.function.arguments || '{}'); } catch {}
        return Response.json({
          requires_approval: true,
          tool_call: {
            id: toolCall.id,
            name: toolInfo.tool_name,
            arguments: args,
          },
          connection_id: toolInfo.connection_id,
          provider_name: toolInfo.provider_name,
          assistant_message: choice.message,
          balance_cents: wallet.balance,
        });
      }

      // Call DeepSeek again with the tool result
      r = await callDS(messages, true);
      if (!r.ok) return Response.json({ error: 'DeepSeek API error', details: r.errText }, { status: 502 });
      dsData = r.data;
      choice = dsData.choices?.[0];
      totalUsage = addUsage(totalUsage, extractUsage(dsData.usage));
    }

    const reply = choice?.message?.content || '';
    const latencyMs = Date.now() - startTime;

    // --- Bot: increment chat count (dedup by conversation_id) ---
    if (botId && conversationId && !isPreview) {
      try {
        const existing = await base44.asServiceRole.entities.BotChat.filter(
          { bot_id: botId, conversation_id: conversationId },
          { limit: 1 }
        );
        if (!existing.items?.length) {
          await base44.asServiceRole.entities.BotChat.create({ bot_id: botId, conversation_id: conversationId });
          if (botRecord) {
            await base44.asServiceRole.entities.Bot.update(botRecord.id, {
              chat_count: (botRecord.chat_count || 0) + 1,
            });
          }
        }
      } catch { /* non-critical */ }
    }

    // --- Calculate costs and charge (one deduction per successful request) ---
    const { balance_cents: newBalance, customer_charge_cents: deductAmount, provider_cost_usd: providerCostUsd } = await chargeUsage(
      base44, user.id, wallet, modelKey, totalUsage, botId ? 'bot' : 'chat', { latencyMs: latencyMs, description: `${botId ? 'Bot' : 'Chat'} — ${modelKey}` },
    );

    return Response.json({
      reply,
      usage: {
        model: modelKey,
        input_tokens: totalUsage.cache_miss_tokens + totalUsage.cache_hit_tokens,
        output_tokens: totalUsage.completion_tokens,
        total_tokens: totalUsage.cache_miss_tokens + totalUsage.cache_hit_tokens + totalUsage.completion_tokens,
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