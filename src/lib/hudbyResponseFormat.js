/**
 * Safe HUDBY structured-response detection.
 *
 * Generic JSON fences remain code unless their payload exactly matches one of
 * the small, supported UI component shapes. This avoids guessing from arbitrary
 * JSON and keeps ordinary JSON/code examples untouched.
 */
export function extractMarkdownText(node) {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(extractMarkdownText).join("");
  if (node && typeof node === "object" && node.props && "children" in node.props) {
    return extractMarkdownText(node.props.children);
  }
  return "";
}

const isRecord = (value) => Boolean(value && typeof value === "object" && !Array.isArray(value));
const isString = (value) => typeof value === "string" && value.trim().length > 0;
const hasOnlyKeys = (value, allowed) => Object.keys(value).every((key) => allowed.includes(key));
const isStatus = (value) => ["pending", "running", "completed", "error"].includes(value);

function isQuestionnaire(value) {
  return isRecord(value) && hasOnlyKeys(value, ["title", "description", "questions"]) &&
    (value.title == null || typeof value.title === "string") &&
    (value.description == null || typeof value.description === "string") &&
    Array.isArray(value.questions) && value.questions.length >= 1 && value.questions.length <= 4 &&
    value.questions.every((question) =>
      isRecord(question) && hasOnlyKeys(question, ["id", "label", "type", "required", "placeholder", "options"]) &&
      isString(question.id) && isString(question.label) &&
      ["single", "multiple", "text"].includes(question.type) &&
      (question.required == null || typeof question.required === "boolean") &&
      (question.placeholder == null || typeof question.placeholder === "string") &&
      (question.options == null || (Array.isArray(question.options) && question.options.length <= 12 &&
        question.options.every((option) => isRecord(option) && hasOnlyKeys(option, ["label", "value"]) &&
          isString(option.label) && isString(option.value))))
    );
}

function isSuggestion(value) {
  return isRecord(value) && hasOnlyKeys(value, ["suggestions"]) &&
    Array.isArray(value.suggestions) && value.suggestions.length >= 1 && value.suggestions.length <= 6 &&
    value.suggestions.every((item) =>
      (isString(item) || (isRecord(item) && hasOnlyKeys(item, ["label", "prompt", "title", "text"]) &&
        isString(item.label || item.title) && isString(item.prompt || item.text || item.label || item.title)))
    );
}

function isPlan(value) {
  return isRecord(value) && hasOnlyKeys(value, ["title", "description", "steps"]) &&
    (value.title == null || typeof value.title === "string") &&
    (value.description == null || typeof value.description === "string") &&
    Array.isArray(value.steps) && value.steps.length >= 1 && value.steps.length <= 30 &&
    value.steps.every((step) => isRecord(step) && hasOnlyKeys(step, ["id", "title", "description", "status"]) &&
      isString(step.title) && (step.description == null || typeof step.description === "string") &&
      (step.status == null || isStatus(step.status)));
}

function isTask(value) {
  return isRecord(value) && hasOnlyKeys(value, ["title", "description", "status", "steps"]) &&
    isString(value.title) && isStatus(value.status) &&
    (value.description == null || typeof value.description === "string") &&
    (value.steps == null || (Array.isArray(value.steps) && value.steps.length <= 30 &&
      value.steps.every((step) => isRecord(step) && hasOnlyKeys(step, ["title", "status"]) &&
        isString(step.title) && (step.status == null || isStatus(step.status)))));
}

function isQueue(value) {
  return isRecord(value) && hasOnlyKeys(value, ["title", "todo", "completed"]) &&
    (value.title == null || typeof value.title === "string") &&
    (value.todo == null || (Array.isArray(value.todo) && value.todo.length <= 50 && value.todo.every(isString))) &&
    (value.completed == null || (Array.isArray(value.completed) && value.completed.length <= 50 && value.completed.every(isString))) &&
    (Array.isArray(value.todo) || Array.isArray(value.completed));
}

function isConfirmation(value) {
  return isRecord(value) && hasOnlyKeys(value, ["title", "description", "confirmLabel", "cancelLabel", "confirmMessage", "cancelMessage"]) &&
    isString(value.title) && ["description", "confirmLabel", "cancelLabel", "confirmMessage", "cancelMessage"]
      .every((key) => value[key] == null || typeof value[key] === "string");
}

function isSources(value) {
  return isRecord(value) && hasOnlyKeys(value, ["sources"]) &&
    Array.isArray(value.sources) && value.sources.length >= 1 && value.sources.length <= 10 &&
    value.sources.every((source) => {
      if (!isRecord(source) || !hasOnlyKeys(source, ["title", "url", "description"]) || (source.description != null && typeof source.description !== "string")) return false;
      if (source.title != null && typeof source.title !== "string") return false;
      try { return ["http:", "https:"].includes(new URL(source.url).protocol); } catch { return false; }
    });
}

const validators = {
  questionnaire: isQuestionnaire,
  suggestion: isSuggestion,
  plan: isPlan,
  task: isTask,
  queue: isQueue,
  confirmation: isConfirmation,
  sources: isSources,
};

export function resolveStructuredResponse(language, raw) {
  const tag = String(language || "").toLowerCase();
  if (tag && tag !== "json" && !tag.startsWith("hudby-")) return null;
  const source = String(raw ?? "").replace(/^\uFEFF/, "").trim();
  if (!source) return null;
  let payload;
  try { payload = JSON.parse(source); } catch { return null; }
  if (!isRecord(payload)) return null;

  if (tag.startsWith("hudby-")) {
    const type = tag.slice(6);
    return validators[type]?.(payload) ? { type, payload } : null;
  }
  for (const [type, validate] of Object.entries(validators)) {
    // Sources are platform-authored metadata and must use the explicit hudby-sources tag.
    if (type !== "sources" && validate(payload)) return { type, payload };
  }
  return null;
}


const PRIVATE_HEADINGS = ["thinking process:", "chain of thought:", "internal reasoning:", "analysis:"];
const PRIVATE_TAGS = ["<think", "<analysis", "<reasoning"];
const FINAL_HEADINGS = /(?:^|\n)\s*(?:final answer|final response)\s*:\s*/i;

function stripReasoningTagsOutsideCode(value) {
  const text = String(value ?? "");
  const fenceLine = /(^|\n)\s*\x60{3}[^\n]*(?:\n|$)/g;
  const strip = (segment) => segment
    .replace(/<(think|analysis|reasoning)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<(think|analysis|reasoning)\b[^>]*>[\s\S]*$/gi, "");
  let output = "";
  let cursor = 0;
  let inFence = false;
  let match;
  while ((match = fenceLine.exec(text))) {
    const segment = text.slice(cursor, match.index);
    output += inFence ? segment : strip(segment);
    output += match[0];
    inFence = !inFence;
    cursor = match.index + match[0].length;
  }
  const remainder = text.slice(cursor);
  output += inFence ? remainder : strip(remainder);
  return output.trim();
}

/**
 * Remove explicit reasoning markup and fail closed when a response consists
 * only of a clearly labelled private-reasoning section.
 */
export function sanitizeAssistantResponse(value) {
  let output = String(value ?? "").replace(/^\uFEFF/, "").trim();
  const heading = PRIVATE_HEADINGS.find((marker) => output.toLowerCase().startsWith(marker));
  const opening = output.match(/^<(think|analysis|reasoning)\b[^>]*>/i);

  if (heading || opening) {
    const body = heading ? output.slice(heading.length) : output.slice(opening[0].length);
    const tagName = opening?.[1]?.toLowerCase();
    if (tagName) {
      const close = new RegExp("</" + tagName + "\\s*>", "i");
      const match = close.exec(body);
      if (match) return sanitizeAssistantResponse(body.slice(match.index + match[0].length));
    } else {
      const tagged = body.match(/<(think|analysis|reasoning)\b[^>]*>[\s\S]*?<\/\1\s*>/i);
      if (tagged) return sanitizeAssistantResponse(body.slice(tagged.index + tagged[0].length));
    }
    const final = FINAL_HEADINGS.exec(body);
    return final ? sanitizeAssistantResponse(body.slice(final.index + final[0].length)) : "";
  }

  return stripReasoningTagsOutsideCode(output);
}

/**
 * Hold the initial prefix while checking for explicit reasoning markers.
 * Normal responses are streamed after the marker check; private reasoning is
 * suppressed until a closing reasoning tag or a labelled final answer.
 */
export function createSafeAssistantStreamFilter(onDelta) {
  let mode = "detect";
  let pending = "";
  let suppressedTag = "";
  const emit = (value) => { if (value) onDelta?.(value); };

  const consumePrivate = () => {
    if (suppressedTag) {
      const close = new RegExp("</" + suppressedTag + "\\s*>", "i").exec(pending);
      if (!close) return;
      const tail = pending.slice(close.index + close[0].length);
      pending = "";
      suppressedTag = "";
      mode = "normal";
      emit(tail);
      return;
    }

    const tag = /<(think|analysis|reasoning)\b[^>]*>/i.exec(pending);
    if (tag) {
      pending = pending.slice(tag.index + tag[0].length);
      suppressedTag = tag[1].toLowerCase();
      consumePrivate();
      return;
    }
    const final = FINAL_HEADINGS.exec(pending);
    if (final) {
      const tail = pending.slice(final.index + final[0].length);
      pending = "";
      mode = "normal";
      emit(tail);
    }
  };

  return {
    push(chunk) {
      const value = String(chunk ?? "");
      if (!value) return;
      if (mode === "normal") { emit(value); return; }
      pending += value;

      if (mode === "reasoning") { consumePrivate(); return; }

      const candidate = pending.trimStart().toLowerCase();
      const possiblePrefix = [...PRIVATE_HEADINGS, ...PRIVATE_TAGS].some((marker) => marker.startsWith(candidate));
      if (possiblePrefix) return;

      const heading = PRIVATE_HEADINGS.find((marker) => candidate.startsWith(marker));
      const tag = pending.trimStart().match(/^<(think|analysis|reasoning)\b[^>]*>/i);
      if (heading) {
        pending = pending.trimStart().slice(heading.length);
        mode = "reasoning";
        consumePrivate();
        return;
      }
      if (tag) {
        pending = pending.trimStart().slice(tag[0].length);
        suppressedTag = tag[1].toLowerCase();
        mode = "reasoning";
        consumePrivate();
        return;
      }

      mode = "normal";
      emit(pending);
      pending = "";
    },
    finish() {
      if (mode === "detect") {
        const candidate = pending.trimStart().toLowerCase();
        const possiblePrefix = [...PRIVATE_HEADINGS, ...PRIVATE_TAGS].some((marker) => marker.startsWith(candidate));
        if (!possiblePrefix) emit(pending);
      }
      pending = "";
    },
  };
}
