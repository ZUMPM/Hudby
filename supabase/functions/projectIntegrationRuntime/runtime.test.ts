import {
  isAllowedProjectOrigin,
  normalizeAirtableFormReference,
  resolveAirtablePageId,
  validateAirtableFormFields,
} from "./runtime.ts";

Deno.test("project runtime allows only the configured Pages project origin", () => {
  const project = { site_name: "hudby-858d696e-hudby-858d696e", deployment_url: "https://e84496ea.hudby-858d696e-hudby-858d696e.pages.dev" };
  if (!isAllowedProjectOrigin("https://202728a1.hudby-858d696e-hudby-858d696e.pages.dev", project)) throw new Error("The project preview alias should be allowed.");
  if (isAllowedProjectOrigin("https://attacker.pages.dev", project)) throw new Error("An unrelated Pages site must not be allowed.");
});

Deno.test("Airtable form references distinguish page IDs from public share IDs", () => {
  const page = normalizeAirtableFormReference("pag12345678901234");
  const share = normalizeAirtableFormReference("https://airtable.com/shr12345678901234");
  if (page.pageId !== "pag12345678901234" || share.shareId !== "shr12345678901234") throw new Error("Form reference normalization failed.");
});

Deno.test("Airtable share IDs resolve to a matching form page or a unique page", () => {
  const matched = resolveAirtablePageId({ pages: [{ id: "pag12345678901234", url: "https://airtable.com/shr12345678901234" }] }, "shr12345678901234");
  const unique = resolveAirtablePageId({ pages: [{ id: "pag22345678901234", name: "Signup" }] }, "shr12345678901234");
  if (matched !== "pag12345678901234" || unique !== "pag22345678901234") throw new Error("Airtable page resolution failed.");
});

Deno.test("Airtable form field validation rejects unknown fields and accepts schema fields", () => {
  const schema = { fields: [
    { fieldId: "fld12345678901234", type: "singleLineText", required: true },
    { fieldId: "fld22345678901234", type: "email", required: true },
  ] };
  const good = validateAirtableFormFields(schema, { fld12345678901234: "Matt", fld22345678901234: "matt@example.com" });
  const bad = validateAirtableFormFields(schema, { fld99999999999999: "not in schema" });
  if (!good.valid || bad.valid) throw new Error("Airtable form field validation failed.");
});
