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
as $$
declare
  auth_method text := event->>'authentication_method';
  authentication_methods jsonb := case
    when jsonb_typeof(event->'claims'->'amr') = 'array' then event->'claims'->'amr'
    else '[]'::jsonb
  end;
begin
  -- Account state is server-managed in app_metadata, never user-editable user_metadata.
  if coalesce((event->'claims'->'app_metadata'->>'deleted')::boolean, false)
    or event->'claims'->'app_metadata'->>'role' = 'banned' then
    return jsonb_build_object(
      'error',
      jsonb_build_object(
        'http_code', 403,
        'message', 'This HUDBY account is disabled.'
      )
    );
  end if;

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
$$;

grant usage on schema public to supabase_auth_admin;
revoke all on function public.hudby_reject_password_auth(jsonb) from public, anon, authenticated;
grant execute on function public.hudby_reject_password_auth(jsonb) to supabase_auth_admin;
```

The function is intentionally a normal invoker function: it reads no tables and performs no privileged data access. The project organization is currently on Supabase Free; the Password Verification Attempt Hook is only available on Teams/Enterprise, so the Custom Access Token Hook is the supported lower-plan option. Supabase documents an `error` object as the rejection output for this hook. Validate OTP, TOTP, signup, email-change and token-refresh behavior before enabling it in production as a separately approved Auth configuration change. Test that password, recovery, magic-link and OAuth token issuance are rejected. Existing access tokens remain usable until expiry; password-derived refreshes are rejected after activation. Do not attempt to null or rewrite Supabase-managed password hashes.


## Immediate database access revocation for deleted accounts (pending reviewed migration)

A JWT's `app_metadata` is a snapshot. A token minted before deletion can still carry `deleted=false` until it expires. The server-side guards above fetch current Auth metadata, but direct PostgREST/Storage access still needs a database-side active-account check. Add a restrictive policy helper to the migration rollout so every authenticated client request checks the current Auth row rather than trusting stale JWT metadata:

```sql
create schema if not exists private;

create or replace function private.hudby_user_is_active()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(
    (
      select
        coalesce((raw_app_meta_data->>'deleted')::boolean, false) = false
        and coalesce(raw_app_meta_data->>'role', 'user') <> 'banned'
      from auth.users
      where id = (select auth.uid())
    ),
    false
  );
$$;

revoke all on function private.hudby_user_is_active() from public, anon;
grant usage on schema private to authenticated;
grant execute on function private.hudby_user_is_active() to authenticated;
```

Add a restrictive `FOR ALL TO authenticated` policy using `private.hudby_user_is_active()` on every client-accessible user-data table, preserving existing ownership policies. The existing 34 client-accessible public tables are the target; keep `openrouter_credit_reservations` service-role-only. Also add the same restrictive policy to `storage.objects` so stale sessions cannot read, upload or delete chat attachments after account deletion:

```sql
create policy "Require active HUDBY account for Storage"
on storage.objects
as restrictive
for all
to authenticated
using ((select private.hudby_user_is_active()))
with check ((select private.hudby_user_is_active()));
```

Production currently has three permissive `storage.objects` policies for authenticated users on the private `chat-attachments` bucket (read, upload and delete), each scoped to the caller's user-id folder. This restrictive policy preserves those ownership checks while adding a fresh account-status check. This migration has not been created or applied. Supabase documents that revoked refresh tokens do not invalidate already-issued access JWTs until expiry, so do not claim immediate database revocation until this policy is deployed and verified.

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

This allows users who have not enrolled a TOTP factor to continue at AAL1, while requiring AAL2 for users who have enrolled a verified TOTP factor. HUDBY currently exposes TOTP only; if phone or another factor type is added later, update the frontend challenge flow and this policy together. Production currently has RLS enabled on all 35 public tables, with 131 existing policies and no restrictive policies. Apply only after classifying user-accessible tables and reviewing every service-role Edge Function that acts on behalf of a user. Service-role requests bypass RLS and must independently verify the JWT, inspect verified TOTP factors, and require `aal2` when a factor exists. The feature branch performs this server-side check in all fourteen reviewed authenticated user-scoped functions: `imageStudio`, `videoStudio`, `createCheckout`, `affiliatePortal`, `adminAction`, `adjustCredits`, `botDirectory`, `botVote`, `codeBuilder`, `deepseekChat`, `mcpConnect`, `mcpManage`, `mcpAdmin`, and `translateUi`. Do not add a blanket policy to the service-role-only `openrouter_credit_reservations` table.

Supabase TOTP does not currently provide built-in recovery codes. The Settings UI supports multiple authenticator factors; users should register a second device before relying on MFA as their only additional factor. Unenrollment requires a fresh authenticator challenge.

## Service-role endpoint audit (2026-11-29)

Read-only review of the canonical Base44-compatibility source and generated Supabase function entrypoints identified the user-scoped service-role surface. All fourteen reviewed authenticated user-scoped functions enforce a fresh server-side active-account check and optional TOTP AAL2 when enrolled. The compatibility layer is retained intentionally; these are active migrated function sources, not permission to remove Base44 compatibility code.

| Function | Authentication / privileged work | MFA follow-up |
| --- | --- | --- |
| `createCheckout` | Resolves the signed-in user, creates Whop checkout configuration, and writes a pending Payment using the service-role shim. | Implemented in canonical source: require enrolled-user AAL2 immediately after resolving the user and before rate-limit or checkout work. |
| `affiliatePortal` | `get_config` is public configuration; authenticated actions create/exchange/refresh/retrieve/logout the current user's Whop OAuth session using service-role access. | Implemented in canonical source for every authenticated action; `get_config` remains public. |
| `adminAction` | Authenticated self-service export/subscription/delete actions and admin-only account, wallet-adjacent, platform and bot management use service-role access. | Implemented in canonical source before self-service/admin action dispatch. Existing role checks remain; MFA does not replace authorization. |
| `adjustCredits` | Admin-only user listing and wallet adjustment through a service-role RPC. | Implemented in canonical source after authentication and before admin role/action processing. |

Production currently has these functions deployed with the following gateway JWT settings: `createCheckout` v141 (gateway verification off), `affiliatePortal` v123 (off), `adminAction` v130 (on), and `adjustCredits` v123 (off). The code still calls the compatibility layer's authenticated-user lookup; gateway verification being off is not itself proof of unauthenticated access, but the in-function authentication must remain mandatory. No production function was changed during this audit.

Resolved in the feature branch: `adminAction.self_delete_data` now runs every personal-data cleanup operation with `Promise.allSettled`, returns a structured `account_deletion_incomplete` failure with the names of failed entities, and does not mark the account deleted until all cleanup succeeds. Successful deletions are idempotent and can be safely retried. Cleanup explicitly removes user-owned bot chats, link projects, knowledge-file records, connector credentials, OAuth sessions, saved sources, source projects, API keys, bots, conversations and settings. It recursively removes only chat-attachments Storage objects below the exact user-id folder. Per-user rate-limit state is removed. Image/video generation billing rows are retained, but prompts, settings, storage paths and provider error details are scrubbed; financial, usage, payment and audit records remain retained; retained usage/audit rows have conversation and deleted API-key references nulled while preserving their financial and security metrics. The deleted flag is now stored in server-controlled `app_metadata`, not user-editable `user_metadata`. On successful deletion, the Auth Admin API also clears profile name, avatar URL, signup-purpose and legacy verification metadata while retaining the registered email and internal provider/role metadata. The server guard reads the deleted flag from Auth on each guarded request. Focused regression tests cover cleanup completion, partial failures, nested storage folders, pagination and bounded removal.

The canonical sources are under `base44/functions/<name>/entry.ts`. The shared request-aware guard at `base44/shared/mfa.ts` now verifies the bearer token subject, fetches current Auth user metadata from Supabase, blocks server-managed deleted/banned accounts, and enforces AAL2 for verified TOTP users. It is used by all fourteen authenticated user-scoped functions: the six high-impact endpoints (`imageStudio`, `videoStudio`, `createCheckout`, `affiliatePortal`, `adminAction`, `adjustCredits`) and the additional endpoints (`botDirectory`, `botVote`, `codeBuilder`, `deepseekChat`, `mcpConnect`, `mcpManage`, `mcpAdmin`, `translateUi`). Generated files under `supabase/functions/<name>/index.ts` must be rebuilt with `scripts/build-provider-functions.mjs`, never hand-edited. The twelve affected generated Supabase bundles were rebuilt from the canonical sources and committed in `b42757b33599f9d68e62aea2d5e66ead863aa337`. The generating workflow passed frontend build, Deno tests, lint/format, Edge Function syntax/import validation, and the Whop PostgreSQL integration test.

## Feature branch implementation status

- Removed `src/pages/ForgotPassword.jsx` and `src/pages/ResetPassword.jsx`.
- Removed password reset routes from `src/App.jsx`.
- Added a Security section in Settings with Supabase TOTP enrollment, QR/manual setup key, verification, factor listing and challenged unenrollment.
- Added a session-level MFA assurance check and a fail-closed challenge gate for users with verified TOTP factors.
- Production password authentication is not yet disabled server-side; the Custom Access Token Hook above is pending migration creation and dashboard activation. Until then, OTP-only is the active UI flow, not a server-enforced guarantee.
- Added a shared server-side optional-MFA check for native and migrated functions. It is applied to `imageStudio`, `videoStudio`, `createCheckout`, `affiliatePortal`, `adminAction`, and `adjustCredits` in their canonical sources.
- Hardened account-data deletion so partial failures are surfaced and retryable, and account deletion is finalized only after all personal-data cleanup succeeds. Added focused Deno regression tests.
- Account deletion status is stored in Supabase `app_metadata` via the Auth Admin API. The client reads it from `supabase.auth.getUser()`, and the shared server guard fetches fresh Auth metadata to block deleted or banned users on 14 critical user-scoped endpoints. Eight non-MFA endpoints use the active-account guard; the six MFA endpoints also enforce TOTP AAL2.
- The checkout, affiliate, admin-action and credit-adjustment canonical sources now enforce enrolled-user AAL2; the regenerated Edge Function bundles are committed; the final-head CI checks are being rerun after the generated-output commit.
- Database AAL2 policies remain pending a reviewed migration.

Account deletion billing disclosure: `self_check_subscriptions` inspects HUDBY's successful recurring-payment history only; it does not query Whop's live subscription status. The response and UI deliberately label it as payment history rather than claiming to know whether a subscription is currently active. The confirmation requires the user to acknowledge that they checked Whop directly and understand account deletion does not cancel recurring billing. If the history lookup fails, the UI explains the limitation and provides a retry; the user must still make the same explicit billing acknowledgement.
