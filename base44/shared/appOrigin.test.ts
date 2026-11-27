import { DEFAULT_APP_URL, resolveAppOrigin } from "./appOrigin.ts";

function assertEquals(actual: string, expected: string, message: string): void {
  if (actual !== expected) {
    throw new Error(`${message}: expected ${expected}, got ${actual}`);
  }
}

Deno.test("checkout return origin defaults to the verified Vercel production app", () => {
  assertEquals(resolveAppOrigin({}), DEFAULT_APP_URL, "Default app origin");
});

Deno.test("checkout return origin accepts the verified production origin", () => {
  assertEquals(
    resolveAppOrigin({ origin: DEFAULT_APP_URL }),
    DEFAULT_APP_URL,
    "Allowed Origin header",
  );
});

Deno.test("checkout return origin rejects arbitrary caller-controlled origins", () => {
  assertEquals(
    resolveAppOrigin({
      origin: "https://attacker.example",
      referer: "https://attacker.example/return",
    }),
    DEFAULT_APP_URL,
    "Untrusted request headers must not become redirect targets",
  );
});

Deno.test("checkout return origin supports an explicitly configured HTTPS app origin", () => {
  const configured = "https://app.hudby.io";
  assertEquals(
    resolveAppOrigin({ origin: configured, configuredAppUrl: configured }),
    configured,
    "Configured app origin",
  );
});

Deno.test("checkout return origin ignores insecure or credential-bearing configuration", () => {
  assertEquals(
    resolveAppOrigin({
      configuredAppUrl: "http://attacker.example",
    }),
    DEFAULT_APP_URL,
    "HTTP configuration must not be trusted",
  );
  assertEquals(
    resolveAppOrigin({
      configuredAppUrl: "https://user:pass@attacker.example",
    }),
    DEFAULT_APP_URL,
    "Credential-bearing configuration must not be trusted",
  );
});
