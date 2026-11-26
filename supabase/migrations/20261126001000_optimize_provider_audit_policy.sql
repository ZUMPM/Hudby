-- Avoid per-row auth.uid() evaluation in the admin-only audit policy.
DROP POLICY IF EXISTS provider_audits_read ON public.provider_audits;

CREATE POLICY provider_audits_read
ON public.provider_audits
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM core.users AS u
    WHERE u.id = (select auth.uid())
      AND u.role = 'admin'
  )
);
