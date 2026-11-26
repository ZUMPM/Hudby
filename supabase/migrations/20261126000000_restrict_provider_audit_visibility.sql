-- Restrict provider connection audit metadata to authenticated administrators.
-- The table contains MCP endpoint URLs, OAuth issuer metadata, scopes and error details.
DROP POLICY IF EXISTS provider_audits_read ON public.provider_audits;

CREATE POLICY provider_audits_read
ON public.provider_audits
FOR SELECT
TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM core.users AS u
    WHERE u.id = auth.uid()::text
      AND u.role = 'admin'
  )
);
