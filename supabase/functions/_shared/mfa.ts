// Canonical MFA guard shared by native and migrated provider Edge Functions.
export { MfaRequiredError, requireMfaForRequest, requireMfaIfEnrolled } from "../../../base44/shared/mfa.ts";
