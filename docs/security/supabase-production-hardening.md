# Supabase production hardening rollout

Status: review/preparation only. No production database or Edge Function changes have been applied.

## Verified production state (2026-11-28)

Project: `vtbxidqshrkbeewpqeaq` (Hudby, ACTIVE_HEALTHY).

### Authentication

- HUDBY's primary sign-in flow is email OTP: `signInWithOtp({ email })` followed by `verifyOtp({ type: "email" })`.
- The app also retains a password recovery/reset flow: `resetPasswordForEmail` and `updateUser({ password })`.
- The production Auth database has 8 users; all 8 currently have a non-empty `auth.users.encrypted_password` value. This confirms password hashes exist, but does not establish whether users selected those passwords or whether they were provisioned during migration.
- Therefore leaked-password protection is not safely classifiable as N/A. Keep it enabled/recommended while password reset remains supported. Do not remove password recovery to silence the advisor.
- Dashboard Auth provider settings were not available through the connected Supabase tools, so password provider enablement and leaked-password protection settings still need dashboard verification.

### Public table privileges

Read-only catalog inspection found that both `anon` and `authenticated` have explicit `TRUNCATE`, `REFERENCES`, and `TRIGGER` grants on 32 public tables. All 35 public tables are owned by `postgres`.

Default table privileges currently grant all table privileges (`arwdDxtm`) to `anon` and `authenticated` for objects created by both `postgres` and `supabase_admin`.

Proposed narrow remediation (preserves SELECT/INSERT/UPDATE/DELETE and sequence privileges):

```sql
REVOKE TRUNCATE, REFERENCES, TRIGGER
  ON ALL TABLES IN SCHEMA public
  FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES
  FROM anon, authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES
  FROM anon, authenticated;
```

Before production execution:
1. Review this SQL against current Supabase/Postgres documentation and current grants.
2. Apply as a reviewed migration, not an ad-hoc console edit.
3. Re-query `information_schema.role_table_grants` and `pg_default_acl`.
4. Verify ordinary table DML and application flows remain intact; confirm `has_table_privilege(..., 'TRUNCATE')`, `REFERENCES`, and `TRIGGER` are false for both client roles.

Migration file creation is pending because the Supabase CLI is not installed in the current execution environment and its package bootstrap timed out. The migration filename must be generated with `supabase migration new`; do not hand-invent a timestamp.

### OpenRouter reservation table advisor

`public.openrouter_credit_reservations` has RLS enabled and no policies. Catalog inspection confirms:
- `anon`: no SELECT or INSERT privilege
- `authenticated`: no SELECT or INSERT privilege
- `service_role`: SELECT and INSERT granted

This is consistent with a service-role-only internal table. Do not add client policies merely to clear the informational advisor finding. Reassess only if application code is intended to access it directly from an authenticated client.

### Whop webhook rollout

- Live `whopWebhook`: version 120, `verify_jwt=false` (expected for a signed provider webhook).
- Live implementation still performs separate transaction lookup, wallet update, and transaction insert operations; duplicate concurrent deliveries can race.
- Repository implementation is in `supabase/functions/whopWebhook/index.ts`, generated from `base44/functions/whopWebhook/entry.ts`.
- Repository implementation verifies both Whop `ws_` literal-key secrets and Standard Webhooks `whsec_` Base64 secrets, enforces timestamp freshness and constant-time signature comparison, and settles payment/refund events through `process_whop_credit_event`.
- Production contains `public.process_whop_credit_event`; its current ACL is restricted to `service_role` (plus owner), and it is SECURITY INVOKER. The migration's unique provider/reference index and atomic RPC are already present.
- Repository bundle includes `deno.json`; deploy both `index.ts` and `deno.json` together.
- Required production secrets to verify by presence only before deployment: `WHOP_WEBHOOK_SECRET`, `SUPABASE_URL`, and `SUPABASE_SERVICE_ROLE_KEY`. Never print or copy their values into logs or PRs.
- No secret-listing tool was available in this session, so secret presence remains unverified.
- No Edge Function deployment has been performed. Obtain explicit production deployment approval after secret preflight, bundle validation, and rollback preparation.

## Change controls

- Branch: `security/supabase-production-hardening`
- No production migrations, Auth settings, secrets, or Edge Functions have been changed.
- No paid Supabase development branch was created.
- Keep database migration approval and Edge Function deployment approval separate.
