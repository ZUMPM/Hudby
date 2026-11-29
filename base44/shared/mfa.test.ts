import {
  accountAccessErrorResponse,
  isAllowedEmailOtpSession,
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

Deno.test("only email OTP-based sessions are accepted", () => {
  const otp = {
    email: "user@example.com",
    phone: "",
    amr: [{ method: "otp", timestamp: 1 }],
  };
  const signup = {
    email: "user@example.com",
    phone: "",
    amr: [{ method: "email/signup", timestamp: 1 }],
  };
  const totp = {
    email: "user@example.com",
    phone: "",
    amr: [{ method: "totp", timestamp: 2 }, { method: "otp", timestamp: 1 }],
  };
  const emailChange = {
    email: "user@example.com",
    phone: "",
    amr: [{ method: "email_change", timestamp: 1 }],
  };

  assertEquals(isAllowedEmailOtpSession(otp), true);
  assertEquals(isAllowedEmailOtpSession(signup), true);
  assertEquals(isAllowedEmailOtpSession(totp), true);
  assertEquals(isAllowedEmailOtpSession(emailChange), true);
});

Deno.test(
  "password, recovery, magic-link, OAuth, phone and malformed sessions fail closed",
  () => {
    const blocked = [
      {
        email: "user@example.com",
        phone: "",
        amr: [{ method: "password", timestamp: 1 }],
      },
      {
        email: "user@example.com",
        phone: "",
        amr: [{ method: "recovery", timestamp: 1 }],
      },
      {
        email: "user@example.com",
        phone: "",
        amr: [{ method: "magiclink", timestamp: 1 }],
      },
      {
        email: "user@example.com",
        phone: "",
        amr: [{ method: "oauth", timestamp: 1 }],
      },
      {
        email: "",
        phone: "+15551234567",
        amr: [{ method: "otp", timestamp: 1 }],
      },
      {
        email: "user@example.com",
        phone: "",
        amr: [],
      },
      {
        email: "user@example.com",
        phone: "",
        amr: [
          { method: "otp", timestamp: 1 },
          {
            method: "password",
            timestamp: 2,
          },
        ],
      },
      {
        email: "user@example.com",
        phone: "",
        amr: [{ timestamp: 1 }],
      },
    ];
    for (const claims of blocked) {
      assertEquals(isAllowedEmailOtpSession(claims), false);
    }
  },
);

Deno.test("unsupported authentication methods return a 403 response", async () => {
  const error = Object.assign(new Error("Email OTP required"), {
    status: 403,
    code: "unsupported_auth_method",
  });
  const response = accountAccessErrorResponse(error);
  assertEquals(response?.status, 403);
  const body = await response?.json();
  assertEquals(body?.code, "unsupported_auth_method");
});
