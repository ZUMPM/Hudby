-- Restrict all provider audit mutations to authenticated administrators.
-- Service-role Edge Functions bypass RLS and retain their server-side write path.
DROP POLICY IF EXISTS provider_audits_create ON public.provider_audits;
DROP POLICY IF EXISTS provider_audits_update ON public.provider_audits;
DROP POLICY IF EXISTS provider_audits_delete ON public.provider_audits;

CREATE POLICY provider_audits_create
ON public.provider_audits
FOR INSERT
TO authenticated
WITH CHECK (
  EXISTS (
    SELECT 1 FROM core.users AS u
    WHERE u.id = (select auth.uid()) AND u.role = 'admin'
  )
);

CREATE POLICY provider_audits_update
ON public.provider_audits
FOR UPDATE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM core.users AS u
    WHERE u.id = (select auth.uid()) AND u.role = 'admin'
  )
)
WITH CHECK (
  EXISTS (
    SELECT 1 FROM core.users AS u
    WHERE u.id = (select auth.uid()) AND u.role = 'admin'
  )
);

CREATE POLICY provider_audits_delete
ON public.provider_audits
FOR DELETE
TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM core.users AS u
    WHERE u.id = (select auth.uid()) AND u.role = 'admin'
  )
);
