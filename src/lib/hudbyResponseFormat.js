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
      if (!isRecord(source) || !hasOnlyKeys(source, ["title", "url", "description"]) && (source.description == null || typeof source.description === "string")) return false;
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
    if (validate(payload)) return { type, payload };
  }
  return null;
}
