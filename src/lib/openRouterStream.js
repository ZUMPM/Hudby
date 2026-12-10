/**
 * Minimal SSE reader shared by the OpenRouter server adapter and HUDBY's browser client.
 * It preserves incomplete UTF-8 and event frames across arbitrary network chunk boundaries.
 */
export async function* readSseEvents(body) {
  if (!body?.getReader) throw new Error("Streaming response body is unavailable.");
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let dataLines = [];
  let eventName = "message";

  const dispatch = () => {
    if (!dataLines.length) {
      eventName = "message";
      return null;
    }
    const event = { event: eventName, data: dataLines.join("\n") };
    dataLines = [];
    eventName = "message";
    return event;
  };

  try {
    while (true) {
      const { value, done } = await reader.read();
      buffer += decoder.decode(value || new Uint8Array(), { stream: !done });
      let boundary;
      while ((boundary = buffer.search(/\r?\n\r?\n/)) >= 0) {
        const frame = buffer.slice(0, boundary);
        const separator = buffer.slice(boundary).match(/^\r?\n\r?\n/)[0];
        buffer = buffer.slice(boundary + separator.length);
        for (const line of frame.split(/\r?\n/)) {
          if (!line || line.startsWith(":")) continue;
          const colon = line.indexOf(":");
          const field = colon < 0 ? line : line.slice(0, colon);
          const raw = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
          if (field === "data") dataLines.push(raw);
          else if (field === "event") eventName = raw || "message";
        }
        const event = dispatch();
        if (event) yield event;
      }
      if (done) break;
    }
    if (buffer.trim()) {
      for (const line of buffer.split(/\r?\n/)) {
        if (!line || line.startsWith(":")) continue;
        const colon = line.indexOf(":");
        const field = colon < 0 ? line : line.slice(0, colon);
        const raw = colon < 0 ? "" : line.slice(colon + 1).replace(/^ /, "");
        if (field === "data") dataLines.push(raw);
        else if (field === "event") eventName = raw || "message";
      }
    }
    const finalEvent = dispatch();
    if (finalEvent) yield finalEvent;
  } finally {
    reader.releaseLock?.();
  }
}

/**
 * Reassembles OpenRouter's streamed Chat Completions response into the same
 * shape returned by the non-streaming endpoint, while forwarding visible text.
 */
function appendAnnotations(message, ...candidates) {
  const current = Array.isArray(message.annotations) ? message.annotations : [];
  const seen = new Set(current.map((annotation) => {
    const citation = annotation?.url_citation || annotation || {};
    return [citation.url || '', citation.start_index ?? '', citation.end_index ?? ''].join('|');
  }));
  for (const candidate of candidates) {
    const values = Array.isArray(candidate) ? candidate : candidate && typeof candidate === 'object' ? [candidate] : [];
    for (const annotation of values) {
      const citation = annotation?.url_citation || annotation || {};
      const key = [citation.url || '', citation.start_index ?? '', citation.end_index ?? ''].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      current.push(annotation);
    }
  }
  if (current.length) message.annotations = current;
}

export async function readOpenRouterStream(response, onDelta, onModel) {
  const completion = {
    id: "",
    model: "",
    choices: [{ index: 0, message: { role: "assistant", content: "" }, finish_reason: null }],
    usage: undefined,
  };
  const toolCalls = new Map();
  let receivedDone = false;
  let streamError = "";

  for await (const event of readSseEvents(response.body)) {
    if (event.event === "error") {
      try {
        const payload = JSON.parse(event.data);
        streamError ||= String(payload?.error?.message || payload?.error || payload?.message || "OpenRouter emitted a stream error.");
      } catch {
        streamError ||= "OpenRouter emitted an unreadable stream error.";
      }
      continue;
    }
    if (event.data === "[DONE]") {
      receivedDone = true;
      break;
    }
    let chunk;
    try {
      chunk = JSON.parse(event.data);
    } catch {
      streamError ||= "OpenRouter returned a malformed streaming event.";
      continue;
    }
    if (chunk.error) {
      streamError ||= String(chunk.error.message || chunk.error);
      continue;
    }
    if (chunk.id) completion.id = chunk.id;
    if (chunk.model) {
      completion.model = chunk.model;
      onModel?.(chunk.model);
    }
    if (chunk.usage && typeof chunk.usage === "object") completion.usage = chunk.usage;

    for (const choice of Array.isArray(chunk.choices) ? chunk.choices : []) {
      const target = completion.choices[0];
      const delta = choice.delta || {};
      if (choice.error) {
        streamError ||= String(choice.error.message || choice.error);
      }
      if (typeof delta.content === "string" && delta.content) {
        target.message.content += delta.content;
        onDelta?.(delta.content);
      }
      if (Array.isArray(delta.tool_calls)) {
        for (const part of delta.tool_calls) {
          const index = Number(part.index || 0);
          const current = toolCalls.get(index) || { id: "", type: "function", function: { name: "", arguments: "" } };
          if (part.id) current.id = part.id;
          if (part.type) current.type = part.type;
          if (part.function?.name) current.function.name += part.function.name;
          if (part.function?.arguments) current.function.arguments += part.function.arguments;
          toolCalls.set(index, current);
        }
      }
      if (choice.finish_reason) target.finish_reason = choice.finish_reason;
      appendAnnotations(target.message, choice.annotations, choice.delta?.annotations, choice.message?.annotations);
    }
    appendAnnotations(completion.choices[0].message, chunk.annotations);
  }

  if (toolCalls.size) {
    completion.choices[0].message.tool_calls = [...toolCalls.entries()]
      .sort(([a], [b]) => a - b)
      .map(([, call]) => call);
  }

  const hasToolCalls = toolCalls.size > 0;
  const hasTerminalReason = Boolean(completion.choices[0].finish_reason);
  if (!receivedDone) streamError ||= "OpenRouter stream ended before its terminal [DONE] marker.";
  if (!hasTerminalReason && !hasToolCalls) streamError ||= "OpenRouter stream ended without a completion finish reason.";
  completion.stream_complete = receivedDone && hasTerminalReason && !streamError;
  if (streamError) completion.error = { message: streamError };
  return completion;
}

/** Reads HUDBY's browser-facing stream and resolves only after final server metadata arrives. */
export async function readHudbyChatStream(response, onDelta, onStatus) {
  let finalData = null;
  for await (const event of readSseEvents(response.body)) {
    let payload;
    try { payload = JSON.parse(event.data); } catch { continue; }
    if (event.event === "delta" || payload.type === "delta") {
      if (typeof payload.delta === "string") onDelta?.(payload.delta);
    } else if (event.event === "status" || payload.type === "status") {
      if (typeof payload.status === "string") onStatus?.(payload.status);
    } else if (event.event === "error" || payload.type === "error") {
      const error = /** @type {Error & { response?: { status: number, data: any } }} */ (new Error(String(payload.error || "The chat stream failed.")));
      error.response = { status: Number(payload.status || 502), data: payload.data || { error: error.message } };
      throw error;
    } else if (event.event === "final" || payload.type === "final") {
      finalData = payload.data || null;
    }
  }
  if (!finalData) throw new Error("The chat stream ended before HUDBY confirmed the completed response.");
  return finalData;
}
