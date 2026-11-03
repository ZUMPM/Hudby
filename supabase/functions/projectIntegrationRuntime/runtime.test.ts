import {
  isAllowedProjectOrigin,
  normalizeAirtableFormReference,
  normalizeAirtableFormSchema,
  resolveAirtablePageId,
  validateAirtableFormFields,
} from "./runtime.ts";

Deno.test("project runtime allows only the configured Pages project origin", () => {
  const project = {
    site_name: "hudby-858d696e-hudby-858d696e",
    deployment_url: "https://e84496ea.hudby-858d696e-hudby-858d696e.pages.dev",
  };
  if (
    !isAllowedProjectOrigin(
      "https://202728a1.hudby-858d696e-hudby-858d696e.pages.dev",
      project,
    )
  ) throw new Error("The project preview alias should be allowed.");
  if (isAllowedProjectOrigin("https://attacker.pages.dev", project)) {
    throw new Error("An unrelated Pages site must not be allowed.");
  }
});

Deno.test("Airtable form references distinguish page IDs from public share IDs", () => {
  const page = normalizeAirtableFormReference("pag12345678901234");
  const share = normalizeAirtableFormReference(
    "https://airtable.com/shr12345678901234",
  );
  if (
    page.pageId !== "pag12345678901234" || share.shareId !== "shr12345678901234"
  ) throw new Error("Form reference normalization failed.");
});

Deno.test("Airtable share IDs resolve to a matching form page or a unique page", () => {
  const matched = resolveAirtablePageId({
    pages: [{
      id: "pag12345678901234",
      url: "https://airtable.com/shr12345678901234",
    }],
  }, "shr12345678901234");
  const unique = resolveAirtablePageId({
    pages: [{ id: "pag22345678901234", name: "Signup" }],
  }, "shr12345678901234");
  if (matched !== "pag12345678901234" || unique !== "pag22345678901234") {
    throw new Error("Airtable page resolution failed.");
  }
});

Deno.test("Airtable form field validation rejects unknown fields and accepts schema fields", () => {
  const schema = {
    fields: [
      { fieldId: "fld12345678901234", type: "singleLineText", required: true },
      { fieldId: "fld22345678901234", type: "email", required: true },
    ],
  };
  const good = validateAirtableFormFields(schema, {
    fld12345678901234: "Matt",
    fld22345678901234: "matt@example.com",
  });
  const bad = validateAirtableFormFields(schema, {
    fld99999999999999: "not in schema",
  });
  if (!good.valid || bad.valid) {
    throw new Error("Airtable form field validation failed.");
  }
});

Deno.test("Airtable MCP's nested sections/rows/elements schema is normalized before submission", () => {
  const schema = normalizeAirtableFormSchema({
    pageId: "pag12345678901234",
    interfaceId: null,
    sections: [{
      rows: [{
        elements: [
          {
            fieldId: "fld12345678901234",
            fieldType: "singleLineText",
            isRequired: true,
            isReadOnly: false,
          },
          {
            fieldId: "fld22345678901234",
            fieldType: "email",
            isRequired: true,
            isReadOnly: false,
          },
          {
            fieldId: "fld32345678901234",
            fieldType: "multilineText",
            isRequired: false,
            isReadOnly: false,
          },
        ],
      }],
    }],
  });
  const validation = validateAirtableFormFields(schema, {
    fld12345678901234: "Matt",
    fld22345678901234: "matt@example.com",
    fld32345678901234: "Hello",
  });
  if (
    !Array.isArray(schema.fields) || schema.fields.length !== 3 ||
    !validation.valid
  ) {
    throw new Error(
      "The live Airtable form schema should normalize into writable field metadata.",
    );
  }
});

Deno.test("Airtable form select choices are carried into validation", () => {
  const schema = normalizeAirtableFormSchema({
    sections: [{
      rows: [{
        elements: [{
          fieldId: "fld42345678901234",
          fieldType: "singleSelect",
          isRequired: true,
          isReadOnly: false,
          options: {
            choices: [{ id: "sel1", name: "Early access" }, {
              id: "sel2",
              name: "Waitlist",
            }],
          },
        }],
      }],
    }],
  });
  const valid = validateAirtableFormFields(schema, {
    fld42345678901234: "Early access",
  });
  const invalid = validateAirtableFormFields(schema, {
    fld42345678901234: "VIP",
  });
  if (!valid.valid || invalid.valid) {
    throw new Error(
      "Airtable select choices must be validated from the nested form schema.",
    );
  }
});

Deno.test("Airtable share IDs resolve the unique form page even when the base has other pages", () => {
  const pages = {
    standaloneForms: [
      { id: "pag12345678901234", name: "Signups", pageType: "form" },
    ],
    interfaces: [
      {
        id: "pbd12345678901234",
        name: "Admin",
        pages: [
          { id: "pag22345678901234", name: "Dashboard", pageType: "dashboard" },
          { id: "pag32345678901234", name: "Records", pageType: "list" },
        ],
      },
    ],
  };
  const resolved = resolveAirtablePageId(pages, "shr12345678901234");
  if (resolved !== "pag12345678901234") {
    throw new Error(
      "The unique published form page should resolve even when other page types exist.",
    );
  }
});

Deno.test("Airtable form schema fields stored directly on sections are normalized", () => {
  const schema = normalizeAirtableFormSchema({
    sections: [{
      elements: [{
        fieldId: "fld52345678901234",
        fieldType: "singleLineText",
        isRequired: true,
        isReadOnly: false,
      }],
    }],
  });
  const validation = validateAirtableFormFields(schema, {
    fld52345678901234: "Taylor",
  });
  if (
    !validation.valid || !Array.isArray(schema.fields) ||
    schema.fields.length !== 1
  ) {
    throw new Error(
      "Direct section elements must be normalized into Airtable form fields.",
    );
  }
});
