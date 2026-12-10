// Conservative preflight budgeting for OpenRouter requests. This is an estimate, not a tokenizer.
const UNKNOWN_CONTEXT_INPUT_LIMIT = 120_000;
const UNKNOWN_CONTEXT_OUTPUT_LIMIT = 16_384;

type OpenRouterPayload = {
  messages?: unknown[];
  tools?: unknown[];
  max_tokens?: number | string;
  max_completion_tokens?: number | string;
  [key: string]: unknown;
};

type OpenRouterModelInfo = {
  context_length?: number | string;
  top_provider?: { max_completion_tokens?: number | string };
};

type BudgetMessage = { [key: string]: unknown; content?: unknown };
type BudgetContentPart = {
  [key: string]: unknown;
  type?: string;
  image_url?: unknown;
  file?: { filename?: string; file_data?: unknown };
};

export function estimateOpenRouterInputTokens(
  payload: OpenRouterPayload,
): number {
  const messages = (Array.isArray(payload?.messages) ? payload.messages : []) as BudgetMessage[];
  const tools = Array.isArray(payload?.tools) ? payload.tools : [];
  let imageCount = 0;
  let pdfCount = 0;
  const budgetMessages = messages.map((message) => {
    const content = Array.isArray(message.content)
      ? (message.content as BudgetContentPart[]).map((part) => {
        if (part?.type === "image_url") {
          imageCount += 1;
          return { ...part, image_url: { url: "[image attachment]" } };
        }
        if (part?.type === "file") {
          pdfCount += 1;
          return { ...part, file: { filename: part.file?.filename || "document.pdf", file_data: "[PDF attachment]" } };
        }
        return part;
      })
      : message.content;
    const annotations = Array.isArray(message.annotations)
      ? (message.annotations as Array<Record<string, unknown>>).map((annotation) => {
        const file = annotation?.file as { content?: BudgetContentPart[]; [key: string]: unknown } | undefined;
        if (annotation?.type !== "file" || !Array.isArray(file?.content)) return annotation;
        const parsedContent = file.content.map((part) => {
          if (part?.type === "image_url") {
            imageCount += 1;
            return { ...part, image_url: { url: "[parsed PDF image]" } };
          }
          if (part?.type === "text") return { ...part, text: "[parsed PDF text]" };
          return part;
        });
        return { ...annotation, file: { ...file, content: parsedContent } };
      })
      : message.annotations;
    return { ...message, content, annotations };
  });
  let serialized = "";
  try {
    serialized = JSON.stringify({ messages: budgetMessages, tools });
  } catch {
    return Number.POSITIVE_INFINITY;
  }
  // Never count base64 file/image payload bytes as tokens. Add conservative
  // per-attachment allowances for vision patches and parsed PDF text instead.
  const attachmentTokens = imageCount * 2_048 + pdfCount * 24_576;
  // Reserve context for possible server-tool results before the model starts.
  // A fetch can return up to max_content_tokens per use; search results receive
  // a conservative 512-token allowance each. This avoids sending a request that
  // only fits before OpenRouter adds retrieved pages to the conversation.
  const serverToolTokens = tools.reduce<number>((total, rawTool) => {
    const tool = rawTool as { type?: string; parameters?: Record<string, unknown> };
    const parameters = tool?.parameters || {};
    if (tool?.type === "openrouter:web_fetch") {
      const usesValue = Number(parameters.max_uses ?? 1);
      const contentValue = Number(parameters.max_content_tokens ?? 10_000);
      const uses = Number.isFinite(usesValue) ? Math.max(1, Math.min(10, Math.floor(usesValue))) : 1;
      const contentTokens = Number.isFinite(contentValue) ? Math.max(256, Math.min(100_000, Math.floor(contentValue))) : 10_000;
      return total + uses * contentTokens;
    }
    if (tool?.type === "openrouter:web_search") {
      const resultsValue = Number(parameters.max_total_results ?? parameters.max_results ?? 5);
      const results = Number.isFinite(resultsValue) ? Math.max(1, Math.min(100, Math.floor(resultsValue))) : 5;
      return total + results * 512;
    }
    return total;
  }, 0);
  // Code, JSON, and multilingual prompts can tokenize more densely than prose.
  return Math.ceil(serialized.length / 2.2) + messages.length * 8 +
    tools.length * 24 + attachmentTokens + serverToolTokens;
}

export function getReasoningRetryMaxTokens(value: unknown = 4_096): number {
  const requested = Number(value);
  return Math.max(
    UNKNOWN_CONTEXT_OUTPUT_LIMIT,
    Number.isFinite(requested) && requested > 0 ? Math.floor(requested) : 0,
  );
}

export function getOpenRouterOutputBudget(
  payload: OpenRouterPayload,
  modelInfo: OpenRouterModelInfo | null,
): {
  ok: boolean;
  maxTokens: number;
  estimatedInputTokens: number;
  contextLength: number;
  reason?: string;
} {
  const requested = Number(payload?.max_tokens ?? payload?.max_completion_tokens);
  const requestedOutput = Number.isFinite(requested) && requested > 0
    ? Math.floor(requested)
    : 8_192;
  const estimatedInputTokens = estimateOpenRouterInputTokens(payload);
  const contextLengthValue = Number(modelInfo?.context_length || 0);
  const contextLength = Number.isFinite(contextLengthValue) &&
      contextLengthValue > 0
    ? Math.floor(contextLengthValue)
    : 0;

  if (!Number.isFinite(estimatedInputTokens)) {
    return {
      ok: false,
      maxTokens: 0,
      estimatedInputTokens,
      contextLength,
      reason: "The prompt could not be safely measured.",
    };
  }

  if (!contextLength) {
    if (estimatedInputTokens > UNKNOWN_CONTEXT_INPUT_LIMIT) {
      return {
        ok: false,
        maxTokens: 0,
        estimatedInputTokens,
        contextLength,
        reason:
          "The prompt exceeds Hudby's safe limit for models without published context metadata.",
      };
    }
    return {
      ok: true,
      maxTokens: Math.min(requestedOutput, UNKNOWN_CONTEXT_OUTPUT_LIMIT),
      estimatedInputTokens,
      contextLength,
    };
  }

  const reserve = Math.max(1_024, Math.ceil(contextLength * 0.08));
  const providerMaxValue = Number(
    modelInfo?.top_provider?.max_completion_tokens || 0,
  );
  const providerMax = Number.isFinite(providerMaxValue) &&
      providerMaxValue > 0
    ? Math.floor(providerMaxValue)
    : contextLength;
  const availableOutput = Math.min(
    contextLength - estimatedInputTokens - reserve,
    providerMax,
  );
  if (availableOutput < 256) {
    return {
      ok: false,
      maxTokens: 0,
      estimatedInputTokens,
      contextLength,
      reason:
        "The prompt and selected sources leave too little safe output capacity for this model.",
    };
  }

  return {
    ok: true,
    maxTokens: Math.min(requestedOutput, availableOutput),
    estimatedInputTokens,
    contextLength,
  };
}


export function fitOpenRouterMessagesToContext(
  payload: OpenRouterPayload,
  modelInfo: OpenRouterModelInfo | null,
): { messages: unknown[]; droppedTurns: number; budget: ReturnType<typeof getOpenRouterOutputBudget> } {
  let messages = Array.isArray(payload?.messages) ? [...payload.messages] : [];
  const originalMessages = [...messages];
  let droppedTurns = 0;
  let budget = getOpenRouterOutputBudget({ ...payload, messages }, modelInfo);
  const originalBudget = budget;
  if (budget.ok) return { messages, droppedTurns, budget };

  // Only remove complete, oldest user turns. Keep every system instruction and
  // the newest user turn (including its assistant/tool-call/tool-result exchange).
  // This is a last-resort context fit, not a summary: no surviving message is
  // rewritten and the model is explicitly told that older turns were omitted.
  while (!budget.ok) {
    const groups: Array<{ start: number; end: number }> = [];
    let current: { start: number; end: number } | null = null;
    for (let index = 0; index < messages.length; index += 1) {
      const message = messages[index] as { role?: string } | null;
      if (message?.role === "system") continue;
      if (message?.role === "user") {
        if (current) groups.push(current);
        current = { start: index, end: index + 1 };
      } else if (current) {
        current.end = index + 1;
      }
    }
    if (current) groups.push(current);
    // Never discard the latest user turn or non-user preamble.
    if (groups.length <= 1) break;

    const oldest = groups[0];
    messages = messages.filter((message, index) =>
      index < oldest.start || index >= oldest.end ||
      (message as { role?: string } | null)?.role === "system"
    );
    droppedTurns += 1;

    const notice = `CONTEXT WINDOW NOTE: ${droppedTurns} earlier conversation turn(s) were omitted to fit the selected model's context window. Use the remaining conversation and the current request; do not imply you can see omitted messages.`;
    const systemIndex = messages.findIndex((message) => (message as { role?: string } | null)?.role === "system");
    if (systemIndex >= 0) {
      const systemMessage = messages[systemIndex] as { [key: string]: unknown; content?: unknown };
      messages[systemIndex] = {
        ...systemMessage,
        content: typeof systemMessage.content === "string"
          ? `${systemMessage.content}\n\n${notice}`
          : notice,
      };
    } else {
      messages.unshift({ role: "system", content: notice });
    }
    budget = getOpenRouterOutputBudget({ ...payload, messages }, modelInfo);
  }

  // If even the latest turn plus all system instructions cannot fit, restore
  // the original history. Do not discard context when doing so cannot make the
  // request safe to send.
  if (!budget.ok && droppedTurns > 0) {
    return { messages: originalMessages, droppedTurns: 0, budget: originalBudget };
  }
  return { messages, droppedTurns, budget };
}
