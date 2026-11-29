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

## Passwordless email authentication and account/MFA RLS enforcement

Migration prepared in the feature branch: `supabase/migrations/20261128220000_hudby_auth_and_mfa_rls.sql`.

The migration creates two security boundaries:

1. `public.hudby_reject_password_auth(event jsonb)` is a Custom Access Token Hook. It permits email OTP, email signup, TOTP step-up, email-change verification and refreshes of sessions whose AMR proves an email OTP/email signup first factor. It rejects password, recovery, magic-link, OAuth, SSO, invite, anonymous and phone-based sessions. It also rejects deleted and banned accounts from server-managed `app_metadata`. The hook returns Supabase's documented `error` object (`http_code` and `message`) for policy rejections, and `claims` for success. Supabase documents both response forms in its [Custom Access Token Hook guide](https://supabase.com/docs/guides/auth/auth-hooks/custom-access-token-hook).

2. `private.hudby_user_can_access()` is a stable, `SECURITY DEFINER` helper owned by the migration role. It checks the current `auth.users.raw_app_meta_data` row for deleted/banned state and checks `auth.mfa_factors` for a verified TOTP factor. It permits AAL1 for users without a verified TOTP factor and requires AAL2 for enrolled users. It does not grant clients direct access to either Auth table. The helper is executable only by `authenticated`.

The migration installs a restrictive `FOR ALL TO authenticated` policy on each RLS-enabled public table with authenticated client privileges, and on `storage.objects`. Restrictive policies are combined with existing permissive ownership/visibility policies; they do not replace them. The internal `openrouter_credit_reservations` table remains service-role-only and receives no client policy.

The policy helper is wrapped in a scalar subquery in each policy so PostgreSQL can evaluate it once per statement rather than once per row. In addition to current Auth metadata and verified TOTP, it validates the JWT email/phone claims and AMR list. This rejects legacy password, magic-link, OAuth, phone, recovery and unknown sessions at the database boundary, including access tokens minted before the Auth Hook is enabled. The check uses current Auth metadata, so an already-issued JWT with stale `deleted=false` or stale role metadata cannot continue accessing PostgREST/Storage after the server-side account status is changed.

### Test and rollout

- `scripts/test-auth-mfa-rls.py` exercises the migration against an ephemeral PostgreSQL service in CI. It tests OTP/signup/TOTP/refresh/email-change acceptance; password/magic-link/phone rejection; active, deleted and banned accounts; AAL1/AAL2 behavior; Storage; and helper grants.
- The migration must be applied only after the latest CI run passes. Applying it adds the database restrictions immediately; the Auth Hook function is installed but is not active until selected in Supabase Authentication > Hooks.
- After migration, enable the Custom Access Token Hook in the Supabase Dashboard and run the email OTP, signup, TOTP challenge, refresh, email-change and negative authentication matrix. Do not enable it until the deployed function and email templates are confirmed to use the numeric OTP code rather than magic links.
- Existing access JWTs are not retroactively reissued. The database helper checks live account metadata for deleted/banned state, while the hook rejects future refreshes for unsupported legacy sessions. Plan normal token expiry/re-authentication; do not modify Supabase-managed password hashes.
- Production migration applied as Supabase migration version `20261129031318` (2026-11-29 UTC). Verified 34 restrictive policies on public tables, one on `storage.objects`, and the helper ownership/execute grants.
- The Custom Access Token Hook function is installed but is not enabled yet. Enable it in Supabase Authentication > Hooks and select `public.hudby_reject_password_auth`.
- The updated Edge Functions are validated and committed in this PR but have not been deployed to production.
- Supabase's opt-in MFA pattern uses restrictive policies; see [Supabase MFA with RLS](https://supabase.com/docs/guides/auth/auth-mfa#enforce-rules-for-mfa-logins).

### Role metadata consistency

The admin role-update path now updates server-managed Auth `app_metadata.role` and the compatibility `core.users.role` record. It attempts to restore the previous Auth metadata if the compatibility update fails. This keeps the banned-account checks in the Auth Hook and private RLS helper aligned with existing admin role management.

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
