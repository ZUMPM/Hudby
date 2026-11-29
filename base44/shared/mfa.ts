// deno-lint-ignore no-import-prefix
import { createClient } from "npm:@supabase/supabase-js@2.118.0";

type MfaFactor = { factor_type?: string; status?: string };
type HttpError = Error & { status?: number; code?: string };

function httpError(message: string, status: number, code?: string): HttpError {
  const error = new Error(message) as HttpError;
  error.status = status;
  if (code) error.code = code;
  return error;
}

export class MfaRequiredError extends Error {
  status = 403;
  code = "mfa_required";

  constructor() {
    super("Complete your authenticator verification before continuing.");
    this.name = "MfaRequiredError";
  }
}

export function isAllowedEmailOtpSession(
  claims: Record<string, unknown>,
): boolean {
  const email = typeof claims.email === "string" ? claims.email.trim() : "";
  const phone = typeof claims.phone === "string" ? claims.phone.trim() : "";
  if (!email || phone || !Array.isArray(claims.amr)) return false;

  const methods = claims.amr.map((entry) => {
    if (!entry || typeof entry !== "object") return null;
    return (entry as Record<string, unknown>).method;
  });
  const allowedMethods = new Set([
    "otp",
    "email/signup",
    "totp",
    "email_change",
  ]);
  const firstFactors = new Set(["otp", "email/signup", "email_change"]);

  return methods.every((method) =>
    typeof method === "string" && allowedMethods.has(method)
  ) &&
    methods.some((method) =>
      typeof method === "string" && firstFactors.has(method)
    );
}

function getAccessToken(req: Request): string {
  const authorization = req.headers.get("Authorization") || "";
  const match = /^Bearer\s+(\S+)$/i.exec(authorization);
  if (!match?.[1]) {
    throw httpError("Authentication required.", 401, "unauthorized");
  }
  return match[1];
}

async function getActiveAccountContext(userId: string, accessToken: string) {
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !anonKey || !serviceRoleKey) {
    throw httpError(
      "Account security verification is temporarily unavailable.",
      503,
      "account_status_unavailable",
    );
  }

  const userClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let claimsData: Awaited<ReturnType<typeof userClient.auth.getClaims>>["data"];
  let claimsError: Awaited<
    ReturnType<typeof userClient.auth.getClaims>
  >["error"];
  try {
    const result = await userClient.auth.getClaims(accessToken);
    claimsData = result.data;
    claimsError = result.error;
  } catch {
    throw httpError(
      "Account security verification is temporarily unavailable.",
      503,
      "account_status_unavailable",
    );
  }
  if (
    claimsError ||
    !claimsData?.claims?.sub ||
    claimsData.claims.sub !== userId
  ) {
    throw httpError(
      "Unable to verify the current account session.",
      401,
      "unauthorized",
    );
  }
  if (!isAllowedEmailOtpSession(claimsData.claims as Record<string, unknown>)) {
    throw httpError(
      "Sign in using your email one-time code to continue.",
      403,
      "unsupported_auth_method",
    );
  }

  const adminClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  let accountData: Awaited<
    ReturnType<typeof adminClient.auth.admin.getUserById>
  >["data"];
  let accountError: Awaited<
    ReturnType<typeof adminClient.auth.admin.getUserById>
  >["error"];
  try {
    const result = await adminClient.auth.admin.getUserById(userId);
    accountData = result.data;
    accountError = result.error;
  } catch {
    throw httpError(
      "Account status verification is temporarily unavailable.",
      503,
      "account_status_unavailable",
    );
  }
  if (accountError) {
    throw httpError(
      "Account status verification is temporarily unavailable.",
      503,
      "account_status_unavailable",
    );
  }
  if (!accountData?.user) {
    throw httpError("The account could not be verified.", 401, "unauthorized");
  }
  if (accountData.user.app_metadata?.deleted === true) {
    throw httpError("This account has been deleted.", 403, "account_deleted");
  }
  if (accountData.user.app_metadata?.role === "banned") {
    throw httpError("This account has been disabled.", 403, "account_banned");
  }
  return { adminClient, claimsData };
}

export function accountAccessErrorResponse(error: unknown): Response | null {
  if (!(error instanceof Error)) return null;
  const candidate = error as HttpError;
  const code = candidate.code;
  if (
    code !== "unauthorized" &&
    code !== "unsupported_auth_method" &&
    code !== "account_deleted" &&
    code !== "account_banned" &&
    code !== "account_status_unavailable" &&
    code !== "mfa_required" &&
    code !== "mfa_unavailable"
  ) {
    return null;
  }
  const status = candidate.status;
  const responseStatus = status === 401 || status === 403 || status === 503
    ? status
    : 500;
  return Response.json(
    { error: candidate.message, code },
    { status: responseStatus },
  );
}

export async function requireActiveUserForRequest(
  userId: string,
  req: Request,
): Promise<void> {
  await getActiveAccountContext(userId, getAccessToken(req));
}

export async function requireMfaForRequest(
  userId: string,
  req: Request,
): Promise<void> {
  await requireMfaIfEnrolled(userId, getAccessToken(req));
}

export async function requireMfaIfEnrolled(
  userId: string,
  accessToken: string,
): Promise<void> {
  const { adminClient, claimsData } = await getActiveAccountContext(
    userId,
    accessToken,
  );
  let factorData: Awaited<
    ReturnType<typeof adminClient.auth.admin.mfa.listFactors>
  >["data"];
  let factorError: Awaited<
    ReturnType<typeof adminClient.auth.admin.mfa.listFactors>
  >["error"];
  try {
    const result = await adminClient.auth.admin.mfa.listFactors({ userId });
    factorData = result.data;
    factorError = result.error;
  } catch {
    throw httpError(
      "Account security verification is temporarily unavailable.",
      503,
      "mfa_unavailable",
    );
  }
  if (factorError || !Array.isArray(factorData?.factors)) {
    throw httpError(
      "Account security verification is temporarily unavailable.",
      503,
      "mfa_unavailable",
    );
  }

  const hasVerifiedFactor = (factorData.factors as MfaFactor[]).some(
    (factor) => factor.factor_type === "totp" && factor.status === "verified",
  );
  if (hasVerifiedFactor && claimsData.claims.aal !== "aal2") {
    throw new MfaRequiredError();
  }
}
