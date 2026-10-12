import { createClientFromRequest } from 'npm:@base44/sdk@0.8.52';
import { secrets } from 'base44:runtime';
import {
  DEFAULT_MODEL, MODEL_API_MAP, DEEPSEEK_PRICING, calcProviderCostUsd, calcCustomerChargeCents,
} from '../../shared/billing.ts';
import { mcpCallTool, refreshAccessToken } from '../../shared/mcpClient.ts';
import { compileBotPrompt, formatKnowledge } from '../../shared/botUtils.ts';

async function getCredentials(base44, connectionId) {
  const page = await base44.asServiceRole.entities.ConnectorCredentials.filter(
    { connection_id: connectionId },
    { limit: 1 }
  );
  return page.items?.[0] || null;
}

async function refreshTokenIfNeeded(base44, cred) {
  if (!cred.token_expires_at || !cred.refresh_token) return cred;
  const expires = new Date(cred.token_expires_at);
  if (expires.getTime() - Date.now() > 5 * 60 * 1000) return cred;
  try {
    const refreshed = await refreshAccessToken(cred.auth_metadata, cred.refresh_token, cred.client_id, cred.client_secret);
    const newExpires = refreshed.expires_in ? new Date(Date.now() + refreshed.expires_in * 1000).toISOString() : null;
    await base44.asServiceRole.entities.ConnectorCredentials.update(cred.id, {
      access_token: refreshed.access_token,
      refresh_token: refreshed.refresh_token || cred.refresh_token,
      token_expires_at: newExpires,
    });
    return { ...cred, access_token: refreshed.access_token };
  } catch { return cred; }
}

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

// DeepSeek (OpenAI-compatible) rejects function names outside [a-zA-Z0-9_-] and
// parameter schemas that use $ref/$defs or aren't type:object. MCP tool names and
// schemas routinely violate both, so we sanitize before sending them.
function cleanSchemaProperties(props) {
  if (!props || typeof props !== 'object' || Array.isArray(props)) return {};
  const out = {};
  for (const [k, v] of Object.entries(props)) {
    if (!v || typeof v !== 'object' || Array.isArray(v)) continue;
    const { $schema, $defs, definitions, $ref, $comment, ...rest } = v;
    if (rest.properties && typeof rest.properties === 'object') rest.properties = cleanSchemaProperties(rest.properties);
    if (rest.items && typeof rest.items === 'object' && !Array.isArray(rest.items)) {
      const { $schema: s2, $defs: d2, definitions: df2, $ref: r2, $comment: c2, ...it } = rest.items;
      if (it.properties && typeof it.properties === 'object') it.properties = cleanSchemaProperties(it.properties);
      rest.items = it;
    }
    out[k] = rest;
  }
  return out;
}

function cleanToolSchema(schema) {
  if (!schema || typeof schema !== 'object' || Array.isArray(schema)) return undefined;
  const { $schema, $defs, definitions, $ref, $comment, ...rest } = schema;
  if (rest.type && rest.type !== 'object') return undefined;
  if (rest.properties && typeof rest.properties === 'object') rest.properties = cleanSchemaProperties(rest.properties);
  return { type: 'object', ...rest };
}

function sanitizeToolBase(raw) {
  return String(raw || 'tool').replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+/, '').slice(0, 55) || 'tool';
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
    const connPage = await base44.asServiceRole.entities.ConnectorConnection.filter(
      { user_id: user.id, status: 'connected' },
      { limit: 50 }
    );
    let connections = connPage.items || [];
    // When the chat passes an explicit active-connector list, only expose those;
    // otherwise expose every connected connector (default behavior).
    const activeIds = Array.isArray(body.active_connectors) ? body.active_connectors : null;
    if (activeIds) connections = connections.filter((c) => activeIds.includes(c.id));

    // Build tool map and DeepSeek tools array (sanitized — see helpers above).
    const toolMap = {};
    const dsTools = [];
    const usedNames = new Set();
    const MAX_TOOLS = 64;

    outer:
    for (let i = 0; i < connections.length; i++) {
      const conn = connections[i];
      if (conn.permission_mode === 'deny_all') continue;
      const tools = conn.tools || [];
      for (const tool of tools) {
        if (dsTools.length >= MAX_TOOLS) break outer;
        const override = conn.tool_overrides?.[tool.name];
        if (override === 'deny') continue;
        let name = `mcp${i}_${sanitizeToolBase(tool.name)}`;
        let n = 2;
        while (usedNames.has(name)) { name = `mcp${i}_${sanitizeToolBase(tool.name)}_${n++}`; }
        usedNames.add(name);
        toolMap[name] = {
          connection_id: conn.id,
          tool_name: tool.name,
          server_url: conn.provider_url,
          permission_mode: override === 'allow' ? 'approve_all' : conn.permission_mode,
          provider_name: conn.provider_name,
        };
        const params = cleanToolSchema(tool.inputSchema);
        dsTools.push({
          type: 'function',
          function: {
            name,
            description: `[${conn.provider_name}] ${tool.description || tool.name}`.slice(0, 1024),
            ...(params ? { parameters: params } : {}),
          },
        });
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
    let totalInputTokens = dsData.usage?.prompt_tokens || 0;
    let totalOutputTokens = dsData.usage?.completion_tokens || 0;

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
      totalInputTokens += dsData.usage?.prompt_tokens || 0;
      totalOutputTokens += dsData.usage?.completion_tokens || 0;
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

    // --- Calculate costs ---
    const providerCostUsd = calcProviderCostUsd(modelKey, totalInputTokens, totalOutputTokens);
    const customerChargeCents = calcCustomerChargeCents(modelKey, totalInputTokens, totalOutputTokens);

    const deductAmount = Math.min(customerChargeCents, wallet.balance);
    const newBalance = wallet.balance - deductAmount;

    await base44.asServiceRole.entities.Wallet.update(wallet.id, {
      balance: newBalance,
      total_spent: (wallet.total_spent || 0) + deductAmount,
    });

    await base44.asServiceRole.entities.Transaction.create({
      user_id: user.id,
      amount: -deductAmount,
      type: 'usage_deduction',
      status: 'completed',
      description: `DeepSeek ${modelKey} — ${totalInputTokens} in / ${totalOutputTokens} out tokens`,
      provider: 'deepseek',
      balance_after: newBalance,
      metadata: { model: modelKey, input_tokens: totalInputTokens, output_tokens: totalOutputTokens },
    });

    await base44.asServiceRole.entities.UsageRecord.create({
      user_id: user.id,
      source: 'chat',
      model: modelKey,
      provider: 'deepseek',
      input_tokens: totalInputTokens,
      output_tokens: totalOutputTokens,
      total_tokens: totalInputTokens + totalOutputTokens,
      provider_cost_cents: Math.round(providerCostUsd * 100),
      customer_charge_cents: deductAmount,
      status: 'success',
      latency_ms: latencyMs,
    });

    return Response.json({
      reply,
      usage: {
        model: modelKey,
        input_tokens: totalInputTokens,
        output_tokens: totalOutputTokens,
        total_tokens: totalInputTokens + totalOutputTokens,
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