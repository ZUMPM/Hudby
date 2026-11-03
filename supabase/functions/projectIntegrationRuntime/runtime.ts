export type ProjectOriginContext = {
  deployment_url?: string | null;
  site_name?: string | null;
  custom_domain?: string | null;
};

export function isAllowedProjectOrigin(
  origin: string,
  project: ProjectOriginContext,
): boolean {
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.hostname !== "localhost") {
    return false;
  }
  const normalizedOrigin = parsed.origin.toLowerCase();
  const explicit = [project.deployment_url, project.custom_domain]
    .filter((value): value is string =>
      typeof value === "string" && value.length > 0
    );
  for (const value of explicit) {
    try {
      if (new URL(value).origin.toLowerCase() === normalizedOrigin) return true;
    } catch {
      // Ignore malformed stored origins.
    }
  }
  const siteName = String(project.site_name || "").trim().toLowerCase();
  if (!siteName) return false;
  const host = parsed.hostname.toLowerCase();
  const suffixes = [".pages.dev", ".netlify.app", ".vercel.app"];
  for (const suffix of suffixes) {
    const root = siteName + suffix;
    if (host === root || host.endsWith("." + root)) return true;
  }
  return parsed.hostname === "localhost";
}

export function normalizeAirtableFormReference(
  value: unknown,
): { pageId: string | null; shareId: string | null } {
  let raw = String(value || "").trim();
  if (!raw) return { pageId: null, shareId: null };
  try {
    if (raw.startsWith("http://") || raw.startsWith("https://")) {
      const url = new URL(raw);
      raw = url.pathname.split("/").filter(Boolean).pop() || "";
    }
  } catch {
    return { pageId: null, shareId: null };
  }
  if (/^pag[A-Za-z0-9]{14}$/.test(raw)) return { pageId: raw, shareId: null };
  if (/^shr[A-Za-z0-9]{14}$/.test(raw)) return { pageId: null, shareId: raw };
  return { pageId: null, shareId: null };
}

function collectPageIds(
  value: unknown,
  shareId: string,
  matched: Set<string>,
  all: Set<string>,
  forms: Set<string>,
): void {
  if (Array.isArray(value)) {
    for (const item of value) {
      collectPageIds(item, shareId, matched, all, forms);
    }
    return;
  }
  if (!value || typeof value !== "object") return;
  const object = value as Record<string, unknown>;
  const serialized = JSON.stringify(object);
  for (const key of ["pageId", "page_id", "id"]) {
    const candidate = object[key];
    if (
      typeof candidate === "string" && /^pag[A-Za-z0-9]{14}$/.test(candidate)
    ) {
      all.add(candidate);
      if (
        String(object.pageType || object.page_type || "").toLowerCase() ===
          "form"
      ) forms.add(candidate);
      if (serialized.includes(shareId)) matched.add(candidate);
    }
  }
  for (const child of Object.values(object)) {
    if (child && typeof child === "object") {
      collectPageIds(child, shareId, matched, all, forms);
    }
  }
}

export function resolveAirtablePageId(
  pagesResult: unknown,
  shareId: string,
): string | null {
  const matches = new Set<string>();
  const all = new Set<string>();
  const forms = new Set<string>();
  collectPageIds(pagesResult, shareId, matches, all, forms);
  if (matches.size === 1) return [...matches][0];
  if (matches.size > 1) return null;
  if (forms.size === 1) return [...forms][0];
  if (forms.size === 0 && all.size === 1) return [...all][0];
  return null;
}

export function normalizeAirtableFormSchema(
  value: unknown,
): Record<string, unknown> {
  function locate(candidate: any): any {
    if (!candidate || typeof candidate !== "object") return null;
    if (Array.isArray(candidate.fields) || Array.isArray(candidate.sections)) {
      return candidate;
    }
    for (const key of ["schema", "form", "data", "result"]) {
      const found = locate(candidate[key]);
      if (found) return found;
    }
    return null;
  }

  const source = locate(value);
  if (!source) return {};
  if (Array.isArray(source.fields)) return source;

  const fields: Record<string, unknown>[] = [];
  const appendElements = (elements: unknown) => {
    for (const element of Array.isArray(elements) ? elements : []) {
      const fieldId = String(element?.fieldId || element?.field_id || "");
      if (!fieldId) continue;
      fields.push({
        fieldId,
        name: element.label || element.name || "",
        type: element.fieldType || element.type || "",
        required: element.isRequired === true || element.required === true,
        readOnly: element.isReadOnly === true || element.readOnly === true,
        hidden: element.isHidden === true || element.hidden === true,
        choices: element.options?.choices || element.choices || [],
        visibilityFilters: element.visibilityFilters ||
          element.visibility_filters || null,
      });
    }
  };
  for (const section of Array.isArray(source.sections) ? source.sections : []) {
    appendElements(section?.elements);
    for (const row of Array.isArray(section?.rows) ? section.rows : []) {
      appendElements(row?.elements);
    }
  }
  return { ...source, fields };
}

export function validateAirtableFormFields(
  schema: Record<string, unknown>,
  input: unknown,
): { valid: boolean; message: string; fields: Record<string, unknown> } {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {
      valid: false,
      message: "Form fields must be an object.",
      fields: {},
    };
  }
  const submitted = input as Record<string, unknown>;
  const rawFields = Array.isArray(schema.fields) ? schema.fields : [];
  if (!rawFields.length) {
    return {
      valid: false,
      message: "Airtable did not return a usable form schema.",
      fields: {},
    };
  }
  const fieldMap = new Map<string, Record<string, unknown>>();
  for (const raw of rawFields) {
    if (!raw || typeof raw !== "object") continue;
    const field = raw as Record<string, unknown>;
    const id = String(field.fieldId || field.field_id || field.id || "");
    if (id) fieldMap.set(id, field);
  }
  if (!fieldMap.size) {
    return {
      valid: false,
      message: "The Airtable form has no writable fields.",
      fields: {},
    };
  }
  const fields: Record<string, unknown> = {};
  for (const [id, value] of Object.entries(submitted)) {
    const field = fieldMap.get(id);
    if (!field) {
      return {
        valid: false,
        message:
          "The submitted form contains a field that is not part of this Airtable form.",
        fields: {},
      };
    }
    if (
      field.readOnly === true || field.read_only === true ||
      field.hidden === true
    ) {
      return {
        valid: false,
        message: "The submitted form contains a read-only or hidden field.",
        fields: {},
      };
    }
    if (value === null || value === undefined) continue;
    if (typeof value === "string" && value.length > 5000) {
      return { valid: false, message: "A form field is too long.", fields: {} };
    }
    if (typeof value === "object" && !Array.isArray(value)) {
      return {
        valid: false,
        message: "Nested objects are not accepted as form field values.",
        fields: {},
      };
    }
    const type = String(field.type || field.fieldType || "").toLowerCase();
    if (
      type.includes("email") &&
      (typeof value !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))
    ) {
      return {
        valid: false,
        message: "Enter a valid email address.",
        fields: {},
      };
    }
    if (
      type.includes("number") || type.includes("currency") ||
      type.includes("percent") || type.includes("rating")
    ) {
      if (typeof value !== "number" || !Number.isFinite(value)) {
        return {
          valid: false,
          message: "A numeric field has an invalid value.",
          fields: {},
        };
      }
    }
    if (type.includes("checkbox") && typeof value !== "boolean") {
      return {
        valid: false,
        message: "A checkbox field must be true or false.",
        fields: {},
      };
    }
    if (
      type.includes("multipleselect") &&
      (!Array.isArray(value) || value.some((item) => typeof item !== "string"))
    ) {
      return {
        valid: false,
        message: "A multi-select field must contain a list of option names.",
        fields: {},
      };
    }
    const rawChoices = Array.isArray(field.choices)
      ? field.choices
      : Array.isArray((field.options as any)?.choices)
      ? (field.options as any).choices
      : [];
    if (
      (type.includes("singleselect") || type.includes("multipleselect")) &&
      rawChoices.length
    ) {
      const choices = new Set(
        rawChoices.map((choice: any) =>
          typeof choice === "string" ? choice : String(choice?.name || "")
        ),
      );
      const values = Array.isArray(value) ? value : [value];
      if (values.some((item) => !choices.has(String(item)))) {
        return {
          valid: false,
          message:
            "A select field contains an option that is not available in Airtable.",
          fields: {},
        };
      }
    }
    fields[id] = value;
  }
  for (const [id, field] of fieldMap) {
    if (
      field.required === true && field.readOnly !== true &&
      field.hidden !== true && !(id in fields)
    ) {
      if (!field.visibilityFilters && !field.visibility_filters) {
        return {
          valid: false,
          message: "A required form field is missing.",
          fields: {},
        };
      }
    }
  }
  if (!Object.keys(fields).length) {
    return {
      valid: false,
      message: "Enter at least one form field.",
      fields: {},
    };
  }
  return { valid: true, message: "Form fields validated.", fields };
}

export function parseMcpToolJson(result: any): any {
  if (result?.isError) {
    throw new Error("The Airtable MCP tool returned an error.");
  }
  if (
    result && typeof result === "object" && !Array.isArray(result) &&
    !Array.isArray(result.content)
  ) return result;
  const text = Array.isArray(result?.content)
    ? result.content.filter((item: any) => item?.type === "text").map((
      item: any,
    ) => String(item.text || "")).join("\n")
    : typeof result === "string"
    ? result
    : "";
  const trimmed = text.trim();
  if (!trimmed) return {};
  try {
    return JSON.parse(trimmed);
  } catch {
    const start = trimmed.indexOf("{");
    const end = trimmed.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(trimmed.slice(start, end + 1));
      } catch { /* return text below */ }
    }
  }
  return { text: trimmed.slice(0, 2000) };
}
