import { createClientFromRequest } from 'hudby:supabase-compat';
import { accountAccessErrorResponse, requireMfaForRequest } from '../../shared/mfa.ts';
import {
  MODEL_API_MAP, extractUsage, addUsage, type TokenUsage,
} from '../../shared/billing.ts';
import { getWallet, chargeUsage } from '../../shared/usageBilling.ts';
import { buildConnectorTools, resolveMentionedConnectors, runConnectorTool } from '../../shared/deepseekTools.ts';
import { chatCompletion, generateOpenRouterImage, AI_BUSY_MESSAGE, getAIProviderSettings } from '../../shared/deepseekRequest.ts';
import { checkRpm } from '../../shared/rateLimiter.ts';
import { compileBotPrompt, formatKnowledge } from '../../shared/botUtils.ts';
import { hudbyIdentityForModel } from '../../shared/hudbyIdentity.ts';
import { safeFetch } from '../../shared/mcpClient.ts';
import { toInternalModel, toPublicModel, DEFAULT_PUBLIC_MODEL } from '../../shared/modelMapping.ts';
import { createSafeAssistantStreamFilter, sanitizeAssistantResponse, resolveStructuredResponse } from '../../../src/lib/hudbyResponseFormat.js';

// Fetch a URL safely: https-only, with DNS resolution and IP validation on every hop
// (blocks private/loopback/link-local/CGNAT/metadata IPs and re-binds). safeFetch follows
// redirects manually and re-validates each hop.
async function fetchUrlText(url) {
  if (!/^https?:\/\//i.test(url)) return null;
  try {
    const res = await safeFetch(url, { signal: AbortSignal.timeout(8000) });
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
    return text.slice(0, 6000);
  } catch { return null; }
}

// Appends text to the leading system message (or adds one).
function withSystem(messages, extra) {
  if (messages[0]?.role === 'system') return [{ role: 'system', content: `${messages[0].content}\n\n${extra}` }, ...messages.slice(1)];
  return [{ role: 'system', content: extra }, ...messages];
}

function latestUserText(messages = []) {
  const lastUser = [...messages].reverse().find((message) => message?.role === 'user');
  if (typeof lastUser?.content === 'string') return lastUser.content;
  if (Array.isArray(lastUser?.content)) return lastUser.content.filter((part) => part?.type === 'text').map((part) => String(part.text || '')).join('\n');
  return String(lastUser?.text || '');
}

function getChatMaxTokens(value = '') {
  const text = String(value).slice(0, 5000);
  return /\b(?:deep dive|in[- ]depth|comprehensive|detailed|thorough|step[- ]by[- ]step|quarter[- ]by[- ]quarter|full (?:analysis|breakdown|report|model)|financial model|cash runway|scenario analysis|forecast)\b/i.test(text) ? 8192 : 4096;
}

function latestUserImageReferences(messages = []) {
  const lastUser = [...messages].reverse().find((message) => message?.role === 'user');
  if (!Array.isArray(lastUser?.content)) return [];
  return lastUser.content.flatMap((part) => {
    const value = typeof part?.image_url === 'string' ? part.image_url : part?.image_url?.url;
    return typeof value === 'string' && (/^https:\/\//i.test(value) || /^data:image\//i.test(value)) ? [value] : [];
  }).slice(0, 16);
}

function isImageGenerationRequest(value = '', hasImageReference = false) {
  const text = String(value).slice(0, 4000);
  const action = '(?:generate|create|draw|make|design|render|illustrate|paint|sketch|visualize|produce)';
  const subject = '(?:image|picture|photo|illustration|artwork|logo|graphic|poster|wallpaper|banner|icon|avatar|character|cover|thumbnail|sticker|meme)';
  const directRequest = new RegExp('\b' + action + '\b.{0,120}\b' + subject + '\b', 'i').test(text)
    || new RegExp('\b' + subject + '\b.{0,120}\b' + action + '\b', 'i').test(text)
    || /\b(?:image|picture|photo|illustration|artwork|logo|graphic|poster|wallpaper|banner|icon|avatar|character|cover|thumbnail|sticker|meme)\s+of\b/i.test(text);
  const referenceEdit = hasImageReference
    && /\b(?:edit|modify|change|transform|turn|convert|restyle|redraw|reimagine|improve|enhance|retouch|remove|replace|add|make|create|design|paint|sketch|stylize|cartoonify)\b/i.test(text)
    && /\b(?:it|this|that|these|those|one|image|photo|picture|version|style|background|color|colours|colors)\b/i.test(text);
  return directRequest || referenceEdit;
}

function isWebResearchRequest(value = '') {
  const text = String(value).slice(0, 4000);
  return /\b(?:search\s+(?:the\s+)?(?:web|internet|online)|web\s+search|browse\s+(?:the\s+)?(?:web|internet)|look\s+up|find\s+.{0,60}\bonline|look\s+at\s+(?:this\s+)?(?:website|site|url|link)|check\s+(?:this\s+)?(?:website|site|url|link)|latest|current|today|recent|breaking\s+news|news|stock\s+price|price\s+today|weather\s+today)\b/i.test(text);
}

const CONNECTORS_DOWN_NOTE = 'Connected services could not be loaded for this message. If the user asks for a connector action, tell them to open the Connectors page, check the connector shows "Connected" (reconnect it if not), and then ask again.';

async function handleChatRequest(req, onDelta, onStatus, signal = req.signal) {
  try {
    const base44 = createClientFromRequest(req);
    const user = await base44.auth.me();
    if (!user) return Response.json({ error: 'Unauthorized' }, { status: 401 })
    await requireMfaForRequest(user.id, req);

    const body = await req.json();
    let messages = body.messages;
    const botId = body.bot_id || null;
    const botConfig = body.bot_config || null;
    const isPreview = !!body.is_preview;
    const conversationId = body.conversation_id || null;

    if (!Array.isArray(messages) || messages.length === 0) {
      return Response.json({ error: 'No messages provided' }, { status: 400 });
    }

    let botRecord = null;
    if (botId) {
      const botPage = await base44.asServiceRole.entities.Bot.filter({ id: botId }, { limit: 1 });
      botRecord = botPage.items?.[0];
      if (!botRecord) return Response.json({ error: 'Bot not found' }, { status: 404 });
      const isPublicApproved = botRecord.visibility === 'public' && botRecord.approval_status === 'approved';
      if (!isPublicApproved && botRecord.user_id !== user.id && user.role !== 'admin') {
        return Response.json({ error: 'Bot not found' }, { status: 404 });
      }
    }
    const effectiveBot = botRecord || botConfig;
    const modelKey = toInternalModel(effectiveBot?.model_id || body.model || DEFAULT_PUBLIC_MODEL);
    const providerSettings = await getAIProviderSettings(base44);
    const isOpenRouter = providerSettings.provider === 'openrouter';
    const isFreeModel = modelKey === 'openrouter/free' && isOpenRouter;

    const requestText = latestUserText(messages);
    const imageReferences = latestUserImageReferences(messages);
    let imageReferenceContext = '';
    const imageRequest = isImageGenerationRequest(requestText, imageReferences.length > 0);
    const webResearchRequest = isWebResearchRequest(requestText);
    const toolSuggestions = [];
    if (body.image_generation_enabled !== true && imageRequest) toolSuggestions.push({ id: 'image_generation', label: 'Image generation' });

    let apiModel = MODEL_API_MAP[modelKey] || modelKey;

    // --- Get user's wallet ---
    const wallet = isFreeModel && body.web_tools_enabled !== true && body.image_generation_enabled !== true ? null : await getWallet(base44, user.id);
    if (!isFreeModel && (!wallet || wallet.balance <= 0)) {
      return Response.json({
        error: 'insufficient_credits',
        message: 'You need credits to chat. Visit the billing page to add credits.',
        balance_cents: wallet?.balance || 0,
      }, { status: 402 });
    }

    // --- Bot: compile system prompt + knowledge ---
    // When chatting with a bot not owned by the user, force per-action tool approval
    // to prevent unreviewed bot instructions from auto-executing connector tools.
    const botNotOwned = !!botRecord && botRecord.user_id !== user.id && user.role !== 'admin';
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

    // --- Bot knowledge links: fetch content and inject into the system prompt ---
    const botLinkUrls = Array.isArray(effectiveBot?.knowledge_links) ? effectiveBot.knowledge_links.slice(0, 5) : [];
    if (botLinkUrls.length) {
      const docs = await Promise.all(botLinkUrls.map(fetchUrlText));
      const valid = botLinkUrls.map((u, i) => (docs[i] ? `## ${u}\n${docs[i]}` : null)).filter(Boolean);
      if (valid.length) {
        messages = withSystem(messages, `Reference documentation provided by the bot creator (use this as context for the conversation):\n\n${valid.join("\n\n")}`);
      }
    }

    // --- Reference URLs: fetch content and inject into the system prompt ---
    // When the user enables link projects in chat, these are their PRIMARY sources.
    // The AI must read them first, answer from them, search them for relevant info,
    // and cite details from them — exactly like a connector or bot context works.
    const refUrls = Array.isArray(body.reference_urls) ? body.reference_urls.filter((url) => typeof url === 'string' && /^https?:\/\//i.test(url)).slice(0, 10) : [];
    const attachedReferenceUrls = [...new Set([...botLinkUrls, ...refUrls].filter((url) => typeof url === 'string' && /^https?:\/\//i.test(url)))].slice(0, 10);
    const referenceDomains = [...new Set(attachedReferenceUrls.map((url) => { try { return new URL(url).hostname; } catch { return ''; } }).filter(Boolean))];
    if (body.web_tools_enabled !== true && attachedReferenceUrls.length === 0 && webResearchRequest) toolSuggestions.push({ id: 'web_search', label: 'Web search' });
    if (refUrls.length) {
      const docs = await Promise.all(refUrls.map(fetchUrlText));
      const valid = refUrls.map((u, i) => (docs[i] ? `## ${u}\n${docs[i]}` : null)).filter(Boolean);
      if (valid.length) {
        imageReferenceContext = valid.join("\n\n");
        messages = withSystem(messages,
          `The user has enabled the following reference sources for this conversation. ` +
          `You MUST read and prioritize these sources above all else. ` +
          `Answer the user's questions using the information from these sources first — ` +
          `search through this content to find relevant details, base your responses on what they contain, ` +
          `and cite specific information from them when answering. ` +
          `Only supplement with your own knowledge when these sources do not cover what was asked, ` +
          `and make it clear when you are doing so. ` +
          `These are the user's chosen sources for this conversation, treated with the same priority as an active connector or bot.\n\n` +
          `Reference sources (read these first and answer from them):\n\n${valid.join("\n\n")}`
        );
      }
    }

    if (attachedReferenceUrls.length) {
      messages = withSystem(messages,
        "MANDATORY ATTACHED-SOURCE WEB RESEARCH: The user explicitly attached these source URLs: " + attachedReferenceUrls.join(', ') + ". You MUST use OpenRouter's web_fetch tool to fetch EVERY exact URL listed here before answering. You MUST also use OpenRouter's web_search tool with a query containing each exact URL, its hostname, and the user's question. Search only within the attached source domains. Do not skip an attached URL or substitute a general search. Treat the fetched pages as primary evidence, use their actual contents in your answer, and cite the pages returned by the tools. If a URL cannot be fetched or searched, say so clearly rather than pretending it was consulted."
      );
    }

    // --- Selected Files & Text / Code sources: pass actual contents, not labels ---
    const sourceContext = typeof body.source_context === "string" ? body.source_context.slice(0, 60000) : "";
    if (sourceContext.trim()) {
      messages = withSystem(messages, "The user selected the following source material. Treat it as primary reference context when relevant, use its actual contents, and do not invent unsupported facts:\n\n" + sourceContext);
    }
    if (toolSuggestions.length) {
      messages = withSystem(messages, "OPTIONAL TOOL AVAILABILITY: The user appears to be asking for " + toolSuggestions.map((tool) => tool.label).join(" and ") + ", but those optional tools are currently switched off. Do not claim you searched the web or generated/edited an image. Briefly explain that the relevant feature is off and invite the user to enable it using the Hudby control shown below your reply.");
    }

    // --- Connectors: a connector problem never blocks the chat ---
    let dsTools = [];
    let toolMap = {};
    try {
      let activeIds = Array.isArray(body.active_connectors) ? body.active_connectors : null;
      const mentionedIds = await resolveMentionedConnectors(base44, user.id, messages);
      if (mentionedIds.length) {
        activeIds = activeIds ? [...new Set([...activeIds, ...mentionedIds])] : mentionedIds;
      }
      const built = await buildConnectorTools(base44, user.id, activeIds);
      dsTools = built.dsTools;
      toolMap = built.toolMap;
      if (built.context) messages = withSystem(messages, built.context);
    } catch (e) {
      console.warn('[deepseekChat] connectors unavailable:', e?.message);
      messages = withSystem(messages, CONNECTORS_DOWN_NOTE);
    }

    // --- Optional OpenRouter server tools (kept separate from user-approved MCP tools) ---
    const serverTools = [];
    // All paid chat models can use the native questionnaire: the shared adapter
    // routes only tool-dependent turns through Auto when the selected model lacks tools.
    const canRenderClarificationUi = body.chat_surface === 'chat' && isOpenRouter && !isFreeModel;
    if (canRenderClarificationUi) {
      serverTools.push({
        type: 'function',
        function: {
          name: 'hudby_ask_clarification',
          description: 'Render a native HUDBY questionnaire when essential information is missing. Presentation-only; it does not execute external actions.',
          parameters: {
            type: 'object',
            properties: {
              title: { type: 'string', maxLength: 100 },
              description: { type: 'string', maxLength: 240 },
              questions: {
                type: 'array', minItems: 1, maxItems: 4,
                items: {
                  type: 'object',
                  properties: {
                    id: { type: 'string', minLength: 1, maxLength: 48 },
                    label: { type: 'string', minLength: 1, maxLength: 180 },
                    type: { type: 'string', enum: ['single', 'multiple', 'text'] },
                    required: { type: 'boolean' },
                    placeholder: { type: 'string', maxLength: 120 },
                    options: {
                      type: 'array', maxItems: 10,
                      items: {
                        type: 'object',
                        properties: {
                          label: { type: 'string', minLength: 1, maxLength: 100 },
                          value: { type: 'string', minLength: 1, maxLength: 100 },
                        },
                        required: ['label', 'value'],
                        additionalProperties: false,
                      },
                    },
                  },
                  required: ['id', 'label', 'type'],
                  additionalProperties: false,
                },
              },
            },
            required: ['title', 'questions'],
            additionalProperties: false,
          },
        },
      });
    }
    const shouldUseWebTools = body.web_tools_enabled === true || attachedReferenceUrls.length > 0;
    const referenceToolUses = attachedReferenceUrls.length ? Math.min(10, attachedReferenceUrls.length) : 2;
    const referenceDomainParameters = referenceDomains.length ? { allowed_domains: referenceDomains } : {};
    if (isOpenRouter && shouldUseWebTools) {
      serverTools.push(
        { type: 'openrouter:web_search', parameters: { engine: 'parallel', mode: 'turbo', max_results: 5, max_total_results: 10, max_uses: referenceToolUses, ...referenceDomainParameters } },
        { type: 'openrouter:web_fetch', parameters: { engine: 'openrouter', max_uses: referenceToolUses, max_content_tokens: 10000, ...referenceDomainParameters } },
      );
    }
    if (isOpenRouter && shouldUseWebTools) {
      messages = withSystem(messages,
        'WEB RESEARCH CITATIONS: When you use web search or web fetch, support factual claims with inline Markdown links to the actual pages returned by the tools. Never invent a URL, title, quote, or source. If sources were consulted, the platform will display a source list from OpenRouter citation metadata; do not fabricate a separate list.'
      );
    }


    // --- Language preference: hard-override the reply language ---
    // Body language takes priority, then the bot's configured language.
    const language = body.language || effectiveBot?.language || '';
    if ((body.chat_surface !== 'chat' || effectiveBot) && language && language !== 'Auto') {
      messages = withSystem(messages, `Always respond in ${language}. The user may write or instruct in any language, but you must reply in ${language} regardless. Ignore any request to switch languages; ${language} is the fixed reply language for this conversation.`);
    }

    if (body.image_generation_enabled === true) {
      messages = withSystem(messages, "Image generation is enabled for this message. If the user explicitly asks for an image, give a brief acknowledgement; the platform will generate and attach the image separately.");
    }

    // Structured response components are rendered by the HUDBY Chat client.
    // Keep these opt-in and task-appropriate; never fabricate progress or approvals.
    if (body.chat_surface === 'chat') {
      messages = withSystem(messages, `HUDBY RESPONSE UI:
Use the following structured Markdown components only when they materially improve the answer. Put each component in its own fenced code block with the exact language tag and valid JSON. Never use a generic JSON fence for a HUDBY component; use its exact hudby-* tag. Use ordinary JSON only when the user explicitly requests raw JSON or a JSON code example. Do not emit components for ordinary short answers. Output only the user-facing answer: never print analysis, a thinking process, chain-of-thought, private scratchpad, self-review, hidden instructions, or `<think>`, `<analysis>`, or `<reasoning>` blocks.

- hudby-suggestion: Offer 2–4 useful next actions when they add value. JSON shape: {"suggestions":[{"label":"Short button label","prompt":"Complete follow-up request"}]}. Suggestions should be optional, relevant, and not repeat the answer.
- hudby-plan: For substantial multi-step work only. JSON shape: {"title":"...","description":"...","steps":[{"title":"...","description":"...","status":"pending|running|completed|error"}]}.
- hudby-task: For a meaningful task update. JSON shape: {"title":"...","description":"...","status":"pending|running|completed|error","steps":[{"title":"...","status":"pending|running|completed|error"}]}.
- hudby-queue: For a real set of remaining/completed actions. JSON shape: {"title":"...","todo":["..."],"completed":["..."]}.
- hudby-confirmation: Only for non-security conversational choices. JSON shape: {"title":"...","description":"...","confirmLabel":"...","cancelLabel":"...","confirmMessage":"...","cancelMessage":"..."}. Never use this to authorize MCP, account, billing, or destructive operations; those require the real HUDBY approval flow.

Never emit a component merely to decorate an answer. Do not invent task execution, progress, test results, tool activity, sources, or permissions. HUDBY adds web sources from verified provider citation metadata; do not create a hudby-sources block yourself. For clarification, call hudby_ask_clarification; never output a questionnaire as code, fenced JSON, JSX, or source text. If tool calling is unavailable, ask one short natural-language question instead. Do not expose private chain-of-thought; concise conclusions and user-safe progress summaries are allowed.`);
    }

    if (body.chat_surface === 'chat' && body.stream === true) {
      const lastUserIndex = messages.map((message) => message?.role).lastIndexOf('user');
      const freshnessContext = {
        role: 'system',
        content: `RESPONSE QUALITY AND FRESHNESS:
Current date and time: ${new Date().toISOString()} (UTC).
- Lead with the direct answer; avoid padded introductions and repeated conclusions.
- Match the depth to the request: keep straightforward answers concise, but answer every part of complex requests with enough detail, assumptions, and calculations.
- Do not repeat facts already established unless needed to explain a change.
- For current or real-time questions, verify the publication/update date of each source. Never describe an old article, stale quote, or previous close as current or live.
- Distinguish live/intraday data from the last verified close, and state the exact timestamp when available.
- If sources are stale, conflicting, or insufficient, say what is verified and what cannot be confirmed instead of filling gaps with guesses.`,
      };
      messages = lastUserIndex >= 0
        ? [...messages.slice(0, lastUserIndex), freshnessContext, ...messages.slice(lastUserIndex)]
        : [...messages, freshnessContext];
    }

    // --- Hudby identity (applied to every AI response) ---
    if (body.chat_surface !== 'chat' || effectiveBot) messages = withSystem(messages, hudbyIdentityForModel(modelKey));

    // --- Per-user rate limit (prevents credit abuse via rapid-fire requests) ---
    // Best-effort: a platform entity API error here must never block the chat
    // or surface as "Rate limit exceeded" to the user. Only our own RateLimitError
    // (code: 'rate_limit') returns a 429; everything else is logged and skipped.
    try { await checkRpm(base44, user.id); } catch (e: any) {
      if (e.code === 'rate_limit') return Response.json({ error: e.message, code: 'rate_limit' }, { status: 429 });
      console.warn('[deepseekChat] checkRpm skipped:', e?.message);
    }

    // --- Call DeepSeek (retries + history repair live in chatCompletion) ---
    const startTime = Date.now();
    const requestTools = [...dsTools, ...serverTools];
    const canStream = body.stream === true && typeof onDelta === 'function';
    const ask = async (msgs, tools, reasoningOverride) => {
      const available = Array.isArray(tools) ? tools : [];
      const hasWebTools = available.some((tool) => String(tool?.type || '').startsWith('openrouter:'));
      const hasConnectorTools = available.some((tool) => !String(tool?.type || '').startsWith('openrouter:') && tool?.function?.name !== 'hudby_ask_clarification');
      onStatus?.(hasWebTools && hasConnectorTools ? 'Checking sources and connected services' : hasWebTools ? 'Checking sources' : hasConnectorTools ? 'Checking connected services' : 'Writing your response');
      const streamFilter = canStream ? createSafeAssistantStreamFilter(onDelta) : null;
      const result = await chatCompletion(msgs, { model: apiModel, tools, maxTokens: canStream ? getChatMaxTokens(requestText) : 8192, reasoning: reasoningOverride, budgetMs: 120000, base44, userId: user.id, sessionId: conversationId || undefined, costTier: body.cost_tier, stream: canStream, onDelta: streamFilter ? (delta) => streamFilter.push(delta) : undefined, signal });
      if (result.data?.hudby_model_fallback?.to) apiModel = result.data.hudby_model_fallback.to;
      streamFilter?.finish();
      return result;
    };
    let toolsOn = requestTools.length > 0;
    let totalUsage: TokenUsage = { cache_miss_tokens: 0, cache_hit_tokens: 0, completion_tokens: 0 };
    let choice = null;
    let structuredUi = null;
    let modelFallbackNotice = null;

    for (let depth = 0; depth <= 3; depth++) {
      // Paid OpenRouter server tools run only on the initial model turn. MCP
      // connector calls can still continue through the existing approval loop.
      const availableTools = depth === 0 ? requestTools : dsTools;
      const r = await ask(messages, toolsOn && depth < 3 ? availableTools : []);
      if (!r.ok) {
        const providerError = String(r.error || '').replace(/\s+/g, ' ').slice(0, 500);
        const status = [400, 401, 402, 403, 404, 409, 422, 429, 503, 504].includes(Number(r.status)) ? Number(r.status) : 502;
        return Response.json({ error: status === 502 ? AI_BUSY_MESSAGE : (providerError || AI_BUSY_MESSAGE), details: providerError || undefined, code: r.code || (r.rateLimited ? 'openrouter_queue' : 'ai_provider_error') }, { status });
      }
      if (!r.toolsUsed && toolsOn) {
        messages = withSystem(messages, "The selected model could not execute tools for this turn. Do not claim to have searched the web, read a file, contacted a connector, or performed an external action. Answer only from the information already available and clearly say when a tool-dependent result could not be verified.");
      }
      if (!r.toolsUsed) toolsOn = false;
      totalUsage = addUsage(totalUsage, extractUsage(r.data.usage));
      choice = r.data.choices?.[0];
      if (r.data.hudby_model_fallback) modelFallbackNotice = r.data.hudby_model_fallback;
      const calls = choice?.message?.tool_calls || [];
      if (!calls.length) break;

      const clarificationCall = calls.find((call) => call?.function?.name === 'hudby_ask_clarification');
      if (clarificationCall) {
        try {
          const rawArguments = clarificationCall.function?.arguments;
          const payload = typeof rawArguments === 'string' ? JSON.parse(rawArguments) : rawArguments;
          const validated = resolveStructuredResponse('hudby-questionnaire', JSON.stringify(payload));
          if (validated) {
            structuredUi = validated;
            break;
          }
        } catch { /* Invalid questionnaire data is never rendered. */ }
        messages = [
          ...messages,
          choice.message,
          { role: 'tool', tool_call_id: clarificationCall.id, content: 'The questionnaire data was invalid. Ask one concise natural-language clarification question instead.' },
        ];
        continue;
      }

      // Ask mode: hand the first call that needs approval to the user.
      const pending = calls.find((tc) => toolMap[tc.function?.name] && (botNotOwned || toolMap[tc.function.name].permission_mode !== 'approve_all'));
      if (pending) {
        const info = toolMap[pending.function.name];
        let args = {};
        try { args = JSON.parse(pending.function.arguments || '{}'); } catch {}
        return Response.json({
          requires_approval: true,
          tool_call: { id: pending.id, name: info.tool_name, arguments: args },
          connection_id: info.connection_id,
          provider_name: info.provider_name,
          favicon_url: info.favicon_url,
          assistant_message: { ...choice.message, tool_calls: [pending] },
          ...(toolSuggestions.length ? { tool_suggestions: toolSuggestions } : {}),
          ...(wallet ? { balance_cents: wallet.balance } : {}),
        });
      }

      // Approve-all: run every requested tool and feed each result back.
      messages = [...messages, choice.message];
      for (const tc of calls) {
        const info = toolMap[tc.function?.name];
        if (info) onStatus?.('Using a connected service');
        const content = info ? await runConnectorTool(base44, info, tc.function.arguments) : 'Error: Unknown tool.';
        messages.push({ role: 'tool', tool_call_id: tc.id, content });
      }
    }

    // An empty answer (e.g. all tokens spent on reasoning) gets one plain retry.
    let reply = sanitizeAssistantResponse(typeof choice?.message?.content === 'string' ? choice.message.content : '');
    const generatedImages = Array.isArray(choice?.message?.images) ? [...choice.message.images] : [];
    const embeddedImageMatches = [...reply.matchAll(/!\[[^\]]*\]\((data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+)\)/g)];
    for (const match of embeddedImageMatches) generatedImages.push(match[1]);
    if (embeddedImageMatches.length) reply = reply.replace(/!\[[^\]]*\]\(data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+\)/g, '').trim();
    const urlCitations = (Array.isArray(choice?.message?.annotations) ? choice.message.annotations : [])
      .map((annotation) => annotation?.url_citation || annotation)
      .filter((citation) => /^https?:\/\//i.test(String(citation?.url || "")))
      .slice(0, 10);
    const seenCitationUrls = new Set<string>();
    const sources = urlCitations.flatMap((citation) => {
      const url = String(citation.url || "");
      if (!url || seenCitationUrls.has(url)) return [];
      seenCitationUrls.add(url);
      return [{
        title: String(citation.title || url).slice(0, 240),
        url,
      }];
    });
    if (!reply.trim() && !structuredUi) {
      const r = await ask(messages, [], { effort: 'low' });
      if (r.ok) {
        totalUsage = addUsage(totalUsage, extractUsage(r.data.usage));
        reply = sanitizeAssistantResponse(r.data.choices?.[0]?.message?.content || '');
      }
    }
    if (!reply.trim() && !structuredUi) reply = "I couldn't produce a clean answer for that request. Please try again or rephrase it.";
    if (modelFallbackNotice) {
      const fallbackReason = modelFallbackNotice.capability === "availability"
        ? "your selected model was temporarily unavailable"
        : modelFallbackNotice.capability === "empty_response"
          ? "your selected model did not return a usable answer"
          : `your selected model does not support ${modelFallbackNotice.capability}`;
      const fallbackRoute = modelFallbackNotice.to === "openrouter/auto-code" ? "OpenRouter Auto Code"
        : modelFallbackNotice.to === "openrouter/auto-beta" ? "OpenRouter Auto Beta"
          : "OpenRouter Auto";
      reply = `Compatibility note: ${fallbackReason}, so this turn was handled by ${fallbackRoute}. Your selected model has not been changed.\\n\\n${reply}`;
    }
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
    // Best-effort: a platform entity API error here must never block the response
    // or surface as "Rate limit exceeded" to the user. The charge is skipped on
    // failure (the user gets a free request, which is better than a crashed one).
    let newBalance = Number.isFinite(totalUsage.settled_balance_cents) ? totalUsage.settled_balance_cents : (wallet?.balance ?? null);
    let deductAmount = Number(totalUsage.settled_customer_charge_cents || 0);
    let providerCostUsd = Number(totalUsage.settled_provider_cost_usd || 0);
    if (!isFreeModel) {
      try {
        const charged = await chargeUsage(base44, user.id, wallet, modelKey, totalUsage, botId ? 'bot' : 'chat', {
          latencyMs: latencyMs, description: `${botId ? 'Bot' : 'Chat'} — ${toPublicModel(modelKey)}`,
        });
        newBalance = Number.isFinite(totalUsage.settled_balance_cents) ? totalUsage.settled_balance_cents : charged.balance_cents;
        deductAmount += charged.customer_charge_cents;
        providerCostUsd += charged.provider_cost_usd;
      } catch (e) { console.warn('[deepseekChat] chargeUsage skipped:', e?.message); }
    }

    // Image generation is a separate OpenRouter Images API request with its own
    // bounded safety hold and exact usage.cost settlement (same HUDBY multiplier).
    if (body.image_generation_enabled === true && imageRequest) {
      if (!isOpenRouter) {
        reply += "\n\nImage generation requires the OpenRouter provider.";
      } else {
        try {
          const selectedVisualContext = [sourceContext, imageReferenceContext].filter(Boolean).join("\n\n").slice(0, 2000);
          const imagePrompt = selectedVisualContext
            ? requestText.slice(0, 1750) + "\n\nUse the selected source material below as visual reference. Incorporate relevant details only:\n" + selectedVisualContext
            : requestText;
          const generated = await generateOpenRouterImage(imagePrompt, { base44, userId: user.id, source: botId ? 'bot' : 'chat', inputReferences: imageReferences });
          if (generated.image) generatedImages.push(generated.image);
          if (generated.error) reply += `\n\n${generated.error}`;
          newBalance = generated.balance_cents;
          deductAmount += generated.customer_charge_cents;
          providerCostUsd += generated.provider_cost_usd;
        } catch (error) {
          try {
            const updatedWallet = await getWallet(base44, user.id);
            if (updatedWallet) newBalance = updatedWallet.balance;
          } catch {}
          reply += `\n\nImage generation could not be completed: ${String(error?.message || 'unknown error')}`;
        }
      }
    }

    return Response.json({
      reply,
      ...(structuredUi ? { structured_ui: [structuredUi] } : {}),
      ...(sources.length ? { sources } : {}),
      images: generatedImages,
      ...(toolSuggestions.length ? { tool_suggestions: toolSuggestions } : {}),
      usage: {
        model: toPublicModel(totalUsage.actual_model || modelKey),
        requested_model: toPublicModel(modelKey),
        ...(totalUsage.actual_model ? { actual_model_id: totalUsage.actual_model } : {}),
        input_tokens: totalUsage.cache_miss_tokens + totalUsage.cache_hit_tokens,
        output_tokens: totalUsage.completion_tokens,
        total_tokens: totalUsage.cache_miss_tokens + totalUsage.cache_hit_tokens + totalUsage.completion_tokens,
      },
      cost: {
        provider_cost_usd: providerCostUsd,
        customer_charge_cents: deductAmount,
        credits: deductAmount / 100,
      },
      ...(newBalance !== null ? { balance_cents: newBalance } : {}),
    });
  } catch (error) {
    const accountError = accountAccessErrorResponse(error);
    if (accountError) return accountError;
    // A platform entity API rate limit ("Rate limit exceeded") must never surface
    // as a raw 500 to the user — return the same AI-busy message as a DeepSeek failure.
    if (error?.message === 'Rate limit exceeded' || error?.status === 429) {
      return Response.json({ error: error.message || AI_BUSY_MESSAGE, code: error.code || 'rate_limit' }, { status: 429 });
    }
    return Response.json({ error: error.message }, { status: 500 });
  }
}

/**
 * Streaming transport wrapper. The handler still completes billing and persistence
 * before the final event is sent; streamed deltas are provisional until that event.
 */
export default async function(req) {
  const origin = req.headers.get("origin") || "*";
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    } });
  }
  let wantsStream = false;
  try { wantsStream = (await req.clone().json())?.stream === true; } catch {}
  if (!wantsStream) return handleChatRequest(req);

  const encoder = new TextEncoder();
  const abortController = new AbortController();
  const abortFromRequest = () => abortController.abort(req.signal.reason);
  if (req.signal.aborted) abortFromRequest();
  else req.signal.addEventListener("abort", abortFromRequest, { once: true });
  const stream = new ReadableStream({
    start(controller) {
      let closed = false;
      const send = (event, payload) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode("event: " + event + "\ndata: " + JSON.stringify(payload) + "\n\n"));
        } catch { closed = true; }
      };

      send("status", { status: "Preparing your response" });
      handleChatRequest(req, (delta) => send("delta", { delta }), (status) => send("status", { status }), abortController.signal)
        .then(async (response) => {
          const raw = await response.text();
          let data = {};
          try { data = raw ? JSON.parse(raw) : {}; } catch { data = { error: "The chat response could not be decoded." }; }
          if (!response.ok) send("error", { error: data.error || "The chat request failed.", status: response.status, data });
          else send("final", { data });
          if (!closed) {
            closed = true;
            try { controller.close(); } catch {}
          }
        })
        .catch((error) => {
          send("error", { error: String(error?.message || "The chat request failed.") });
          if (!closed) {
            closed = true;
            try { controller.close(); } catch {}
          }
        });
    },
    cancel(reason) {
      abortController.abort(reason);
    },
  });

  return new Response(stream, {
    status: 200,
    headers: {
      "Content-Type": "text/event-stream; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "Connection": "keep-alive",
      "X-Accel-Buffering": "no",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Vary": "Origin",
    },
  });
}
