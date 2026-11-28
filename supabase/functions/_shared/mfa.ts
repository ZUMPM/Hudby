import { createClient } from "npm:@supabase/supabase-js@2.118.0";

type MfaFactor = { factor_type?: string; status?: string };

export class MfaRequiredError extends Error {
  status = 403;
  code = "mfa_required";

  constructor() {
    super("Complete your authenticator verification before continuing.");
    this.name = "MfaRequiredError";
  }
}

export async function requireMfaIfEnrolled(userId: string, accessToken: string): Promise<void> {
  const url = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");

  if (!url || !anonKey || !serviceRoleKey) {
    const error = new Error("Account security verification is temporarily unavailable.") as Error & { status?: number };
    error.status = 503;
    throw error;
  }

  const userClient = createClient(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: claimsData, error: claimsError } = await userClient.auth.getClaims(accessToken);
  if (claimsError || !claimsData?.claims?.sub || claimsData.claims.sub !== userId) {
    const error = new Error("Unable to verify the current account session.") as Error & { status?: number };
    error.status = 401;
    throw error;
  }

  const adminClient = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: factorData, error: factorError } = await adminClient.auth.admin.mfa.listFactors({ userId });
  if (factorError || !Array.isArray(factorData?.factors)) {
    const error = new Error("Account security verification is temporarily unavailable.") as Error & { status?: number };
    error.status = 503;
    throw error;
  }

  const hasVerifiedFactor = (factorData.factors as MfaFactor[]).some((factor) => factor.factor_type === "totp" && factor.status === "verified");
  if (hasVerifiedFactor && claimsData.claims.aal !== "aal2") {
    throw new MfaRequiredError();
  }
}
