import {
  accountAccessErrorResponse,
  MfaRequiredError,
} from "./mfa.ts";

function assertEquals(actual: unknown, expected: unknown): void {
  if (actual !== expected) {
    throw new Error(`Expected ${String(expected)}; got ${String(actual)}`);
  }
}

Deno.test("MFA-required errors return a 403 response", async () => {
  const response = accountAccessErrorResponse(new MfaRequiredError());
  assertEquals(response?.status, 403);
  const body = await response?.json();
  assertEquals(body?.code, "mfa_required");
});

Deno.test("MFA verification outages fail closed with 503", async () => {
  const error = Object.assign(new Error("MFA service unavailable"), {
    status: 503,
    code: "mfa_unavailable",
  });
  const response = accountAccessErrorResponse(error);
  assertEquals(response?.status, 503);
  const body = await response?.json();
  assertEquals(body?.code, "mfa_unavailable");
});
