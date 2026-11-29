# Supabase production hardening rollout

Status: review/preparation only. No production database or Edge Function changes have been applied.

## Verified production state (2026-11-28)

Project: `vtbxidqshrkbeewpqeaq` (Hudby, ACTIVE_HEALTHY).

### Authentication

- HUDBY's active sign-in flow is email OTP: `signInWithOtp({ email })` followed by `verifyOtp({ type: "email" })`.
- The password-recovery and password-setting pages have now been removed from the feature branch, and `/forgot-password` and `/reset-password` are no longer registered routes.
- The production Auth database has 8 users; all 8 currently have a non-empty `auth.users.encrypted_password` value. This confirms password hashes exist, but does not establish whether users selected those passwords or whether they were provisioned during migration.
- Removing the UI is not sufficient to disable password authentication: Supabase's Email provider supports both OTP and password auth. The documented route to reject password-based token issuance while retaining OTP is a Custom Access Token Hook that rejects `authentication_method = 'password'`. That hook still needs to be installed and enabled in production.
- Existing access tokens may remain valid until they expire or sessions are revoked. Plan a controlled session refresh/re-authentication after the hook is enabled.
- Once password authentication is rejected server-side and no password recovery UI remains, leaked-password protection becomes unnecessary for HUDBY's intended auth flow. Do not directly edit `auth.users.encrypted_password`; leave Supabase-managed Auth records intact.
- Dashboard Auth provider and hook settings were not changed in this phase.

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

## Passwordless-only enforcement (pending production migration + Auth hook activation)

The feature branch removes the two password recovery pages and their routes. That removes the user-facing reset flow but does not disable Supabase's password grant: the Email provider is shared by email OTP and email/password.

Use a Supabase Custom Access Token Hook to reject password authentication while allowing OTP, MFA, refresh and other intentionally supported methods. The hook must be enabled in Authentication > Hooks after its SQL function has been installed:

```sql
create or replace function public.hudby_reject_password_auth(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $
declare
  auth_method text := event->>'authentication_method';
  authentication_methods jsonb := coalesce(event->'claims'->'amr', '[]'::jsonb);
begin
  -- HUDBY first-factor authentication is email OTP only. TOTP is permitted
  -- as the enrolled second factor; email signup/change and refresh are allowed.
  if auth_method is null or auth_method not in ('otp', 'totp', 'email/signup', 'email_change', 'token_refresh') then
    return jsonb_build_object(
      'error',
      jsonb_build_object(
        'http_code', 403,
        'message', 'HUDBY supports email one-time-code sign-in only.'
      )
    );
  end if;

  -- A refresh must not keep a legacy password/OAuth/recovery session alive.
  if auth_method in ('token_refresh', 'email_change') and (
    not exists (
      select 1
      from jsonb_array_elements(authentication_methods) as method
      where method->>'method' in ('otp', 'totp', 'email/signup')
    )
    or exists (
      select 1
      from jsonb_array_elements(authentication_methods) as method
      where method->>'method' not in ('otp', 'totp', 'email/signup', 'email_change', 'token_refresh')
    )
  ) then
    return jsonb_build_object(
      'error',
      jsonb_build_object(
        'http_code', 403,
        'message', 'This session used an unsupported sign-in method. Sign in again using your email one-time code.'
      )
    );
  end if;

  -- Supabase's successful Custom Access Token Hook response is the claims object.
  return jsonb_build_object('claims', event->'claims');
end;
$;

grant usage on schema public to supabase_auth_admin;
grant execute on function public.hudby_reject_password_auth(jsonb) to supabase_auth_admin;
revoke all on function public.hudby_reject_password_auth(jsonb)
  from public, anon, authenticated;
```

The function is intentionally a normal invoker function: it reads no tables and performs no privileged data access. The project organization is currently on Supabase Free; the Password Verification Attempt Hook is only available on Teams/Enterprise, so the Custom Access Token Hook is the supported lower-plan option. Supabase documents an `error` object as the rejection output for this hook. Validate OTP, TOTP, signup, email-change and token-refresh behavior before enabling it in production as a separately approved Auth configuration change. Test that password, recovery, magic-link and OAuth token issuance are rejected. Existing access tokens remain usable until expiry; password-derived refreshes are rejected after activation. Do not attempt to null or rewrite Supabase-managed password hashes.

## Optional TOTP MFA enforcement (pending reviewed migration)

The branch adds authenticator enrollment, verification, removal and a sign-in gate using Supabase Auth MFA. Enrollment is optional. Supabase exposes verified factors and the session assurance level (`aal1` / `aal2`).

Frontend gating is not sufficient on its own. Supabase's recommended opt-in RLS rule is restrictive so it applies in addition to existing permissive ownership policies. For each user-accessible public table with RLS enabled, add a restrictive policy using the following expression for both `USING` and `WITH CHECK`:

```sql
array[(select auth.jwt()->>'aal')] <@ (
  select case
    when count(id) > 0 then array['aal2']
    else array['aal1', 'aal2']
  end
  from auth.mfa_factors
  where (select auth.uid()) = user_id
    and factor_type = 'totp'
    and status = 'verified'
)
```

This allows users who have not enrolled a TOTP factor to continue at AAL1, while requiring AAL2 for users who have enrolled a verified TOTP factor. HUDBY currently exposes TOTP only; if phone or another factor type is added later, update the frontend challenge flow and this policy together. Production currently has RLS enabled on all 35 public tables, with 131 existing policies and no restrictive policies. Apply only after classifying user-accessible tables and reviewing every service-role Edge Function that acts on behalf of a user. Service-role requests bypass RLS and must independently verify the JWT, inspect verified TOTP factors, and require `aal2` when a factor exists. The feature branch performs this server-side check in all six reviewed user-scoped functions: `imageStudio`, `videoStudio`, `createCheckout`, `affiliatePortal`, `adminAction`, and `adjustCredits`. Do not add a blanket policy to the service-role-only `openrouter_credit_reservations` table.

Supabase TOTP does not currently provide built-in recovery codes. The Settings UI supports multiple authenticator factors; users should register a second device before relying on MFA as their only additional factor. Unenrollment requires a fresh authenticator challenge.

## Service-role endpoint audit (2026-11-28)

Read-only review of the canonical Base44-compatibility source and generated Supabase function entrypoints found these authenticated endpoints still missing the shared server-side MFA check. The compatibility layer is retained intentionally; these are active migrated function sources, not permission to remove Base44 compatibility code.

| Function | Authentication / privileged work | MFA follow-up |
| --- | --- | --- |
| `createCheckout` | Resolves the signed-in user, creates Whop checkout configuration, and writes a pending Payment using the service-role shim. | Implemented in canonical source: require enrolled-user AAL2 immediately after resolving the user and before rate-limit or checkout work. |
| `affiliatePortal` | `get_config` is public configuration; authenticated actions create/exchange/refresh/retrieve/logout the current user's Whop OAuth session using service-role access. | Implemented in canonical source for every authenticated action; `get_config` remains public. |
| `adminAction` | Authenticated self-service export/subscription/delete actions and admin-only account, wallet-adjacent, platform and bot management use service-role access. | Implemented in canonical source before self-service/admin action dispatch. Existing role checks remain; MFA does not replace authorization. |
| `adjustCredits` | Admin-only user listing and wallet adjustment through a service-role RPC. | Implemented in canonical source after authentication and before admin role/action processing. |

Production currently has these functions deployed with the following gateway JWT settings: `createCheckout` v141 (gateway verification off), `affiliatePortal` v123 (off), `adminAction` v130 (on), and `adjustCredits` v123 (off). The code still calls the compatibility layer's authenticated-user lookup; gateway verification being off is not itself proof of unauthenticated access, but the in-function authentication must remain mandatory. No production function was changed during this audit.

Resolved in the feature branch: `adminAction.self_delete_data` now runs every personal-data cleanup operation with `Promise.allSettled`, returns a structured `account_deletion_incomplete` failure with the names of failed entities, and does not mark the account deleted until all cleanup succeeds. Successful deletions are idempotent and can be safely retried. Cleanup explicitly removes user-owned bot chats, link projects, knowledge-file records, connector credentials, OAuth sessions, saved sources, source projects, API keys, bots, conversations and settings. It recursively removes only chat-attachments Storage objects below the exact user-id folder. Per-user rate-limit state is removed. Image/video generation billing rows are retained, but prompts, settings and storage-path metadata are scrubbed; financial, usage, payment and audit records remain retained. Financial, usage, payment and audit records remain retained. Focused regression tests cover concurrent completion and partial failures.

The canonical sources are under `base44/functions/<name>/entry.ts`. The branch now has a shared request-aware guard at `base44/shared/mfa.ts`, re-exported through `supabase/functions/_shared/mfa.ts` for the native Image/Video functions. The four migrated endpoint sources now call the guard; error handling preserves the helper's 401/403/503 statuses and `mfa_required` code. Generated files under `supabase/functions/<name>/index.ts` must be rebuilt with `scripts/build-provider-functions.mjs`, never hand-edited. This source-only batch is awaiting generated bundle output and CI validation before it is ready for the PR branch.

## Feature branch implementation status

- Removed `src/pages/ForgotPassword.jsx` and `src/pages/ResetPassword.jsx`.
- Removed password reset routes from `src/App.jsx`.
- Added a Security section in Settings with Supabase TOTP enrollment, QR/manual setup key, verification, factor listing and challenged unenrollment.
- Added a session-level MFA assurance check and a fail-closed challenge gate for users with verified TOTP factors.
- Production password authentication is not yet disabled server-side; the Custom Access Token Hook above is pending migration creation and dashboard activation. Until then, OTP-only is the active UI flow, not a server-enforced guarantee.
- Added a shared server-side optional-MFA check for native and migrated functions. It is applied to `imageStudio`, `videoStudio`, `createCheckout`, `affiliatePortal`, `adminAction`, and `adjustCredits` in their canonical sources.
- Hardened account-data deletion so partial failures are surfaced and retryable, and account deletion is finalized only after all personal-data cleanup succeeds. Added focused Deno regression tests.
- The checkout, affiliate, admin-action and credit-adjustment canonical sources now enforce enrolled-user AAL2; regenerated Edge Function bundles and CI validation remain pending.
- Database AAL2 policies remain pending a reviewed migration.