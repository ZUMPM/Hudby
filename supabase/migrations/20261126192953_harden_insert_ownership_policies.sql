-- Security hardening: inserts into these tables were allowed for ANY caller (role public, WITH CHECK true),
-- which let a user (or an unauthenticated client) create rows owned by another user's created_by_id.
-- The Base44 shim always fills created_by_id with the session user's id, so legitimate inserts still pass.
-- Already applied to production (version 20261126192953) and verified via pg_policies.
-- Rollback: alter policy <name> on public.<table> to public with check (true);

alter policy api_keys_create on public.api_keys
  to authenticated
  with check (created_by_id = (select auth.uid())::text);

alter policy code_projects_create on public.code_projects
  to authenticated
  with check (created_by_id = (select auth.uid())::text);

alter policy conversations_create on public.conversations
  to authenticated
  with check (created_by_id = (select auth.uid())::text);

alter policy link_projects_create on public.link_projects
  to authenticated
  with check (created_by_id = (select auth.uid())::text);

alter policy user_settingses_create on public.user_settingses
  to authenticated
  with check (created_by_id = (select auth.uid())::text);
