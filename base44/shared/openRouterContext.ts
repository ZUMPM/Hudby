// Conservative preflight budgeting for OpenRouter requests. This is an estimate, not a tokenizer.
const UNKNOWN_CONTEXT_INPUT_LIMIT = 120_000;
const UNKNOWN_CONTEXT_OUTPUT_LIMIT = 16_384;

type OpenRouterPayload = {
  messages?: unknown[];
  tools?: unknown[];
  max_tokens?: number | string;
  [key: string]: unknown;
};

type OpenRouterModelInfo = {
  context_length?: number | string;
  top_provider?: { max_completion_tokens?: number | string };
};

export function estimateOpenRouterInputTokens(
  payload: OpenRouterPayload,
): number {
  const messages = Array.isArray(payload?.messages) ? payload.messages : [];
  const tools = Array.isArray(payload?.tools) ? payload.tools : [];
  let serialized = "";
  try {
    serialized = JSON.stringify({ messages, tools });
  } catch {
    return Number.POSITIVE_INFINITY;
  }
  // Code, JSON, and multilingual prompts can tokenize more densely than prose.
  // 2.2 characters/token plus per-message/tool framing is deliberately conservative.
  return Math.ceil(serialized.length / 2.2) + messages.length * 8 +
    tools.length * 24;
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
  const requested = Number(payload?.max_tokens);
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
