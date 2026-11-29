#!/usr/bin/env python3
"""Integration-test the temporary Image Studio media and analysis migration."""

import json
import os
from pathlib import Path

import psycopg2

CONNECT = {
    "host": os.environ["PGHOST"],
    "port": os.environ["PGPORT"],
    "dbname": os.environ["PGDATABASE"],
    "user": os.environ["PGUSER"],
    "password": os.environ["PGPASSWORD"],
}

MIGRATION = Path(
    "supabase/migrations/20261129220000_image_studio_temporary_media_and_analysis.sql"
)

FIXTURE = """
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    CREATE ROLE service_role NOLOGIN BYPASSRLS;
  END IF;
END
$roles$;

CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS private;
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid
LANGUAGE sql STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub', '')::uuid
$$;
CREATE OR REPLACE FUNCTION auth.jwt()
RETURNS jsonb
LANGUAGE sql STABLE
AS $$
  SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb)
$$;
GRANT USAGE ON SCHEMA auth TO authenticated;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.jwt() TO authenticated;

CREATE OR REPLACE FUNCTION private.hudby_user_can_access()
RETURNS boolean
LANGUAGE sql STABLE
AS $$
  SELECT coalesce((auth.jwt()->>'hudby_active')::boolean, false)
$$;
GRANT USAGE ON SCHEMA private TO authenticated;
GRANT EXECUTE ON FUNCTION private.hudby_user_can_access() TO authenticated;

CREATE TABLE public.image_generations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id text NOT NULL,
  status text NOT NULL
    CHECK (status IN ('submitting','submission_unknown','completed','completed_settlement_pending','failed')),
  storage_paths text[] NOT NULL DEFAULT '{}'
);
INSERT INTO public.image_generations (user_id, status, storage_paths)
VALUES
  ('10000000-0000-0000-0000-000000000001', 'completed', ARRAY['legacy/user-a.png']),
  ('10000000-0000-0000-0000-000000000002', 'completed_settlement_pending', ARRAY['legacy/user-b.png']);

CREATE TABLE public.wallets (user_id text PRIMARY KEY, balance numeric NOT NULL DEFAULT 0);
GRANT USAGE ON SCHEMA public TO authenticated, service_role;
GRANT SELECT ON public.image_generations TO authenticated;
GRANT ALL ON public.image_generations TO service_role;
GRANT ALL ON public.wallets TO service_role;
"""

def run_as(role, claims, statement, params=None, expect_allowed=True):
    with psycopg2.connect(**CONNECT) as conn:
        with conn.cursor() as cur:
            cur.execute(f"SET LOCAL ROLE {role}")
            cur.execute(
                "SELECT set_config('request.jwt.claims', %s, true)",
                (json.dumps(claims),),
            )
            try:
                cur.execute(statement, params or ())
                rows = cur.fetchall() if cur.description else None
                if not expect_allowed:
                    raise AssertionError(f"Expected database denial: {statement}")
                return rows
            except psycopg2.Error as error:
                if expect_allowed:
                    raise
                if error.pgcode != "42501":
                    raise AssertionError(
                        f"Expected permission denial 42501, got {error.pgcode}"
                    ) from error

with psycopg2.connect(**CONNECT) as conn:
    with conn.cursor() as cur:
        cur.execute(FIXTURE)
        cur.execute(MIGRATION.read_text())

        cur.execute("""
          SELECT status, storage_paths, output_images
          FROM public.image_generations
          ORDER BY user_id
        """)
        legacy_rows = cur.fetchall()
        assert legacy_rows == [
            ("completed", ["legacy/user-a.png"], []),
            ("completed_settlement_pending", ["legacy/user-b.png"], []),
        ], f"Legacy generation rows were not preserved: {legacy_rows}"

        cur.execute("""
          SELECT
            relrowsecurity,
            has_table_privilege('authenticated', 'public.image_analysis_requests', 'SELECT'),
            has_table_privilege('authenticated', 'public.image_analysis_requests', 'INSERT'),
            has_table_privilege('anon', 'public.image_analysis_requests', 'SELECT'),
            has_table_privilege('service_role', 'public.image_analysis_requests', 'INSERT')
          FROM pg_class
          WHERE oid = 'public.image_analysis_requests'::regclass
        """)
        assert cur.fetchone() == (True, True, False, False, True), (
            "Analysis table RLS or role grants are not restrictive"
        )

        cur.execute("""
          SELECT count(*)
          FROM pg_policies
          WHERE schemaname = 'public'
            AND tablename = 'image_analysis_requests'
            AND policyname = 'Users can read their own image analyses'
            AND cmd = 'SELECT'
        """)
        assert cur.fetchone()[0] == 1, "Owner-only analysis SELECT policy is missing"

        cur.execute("""
          SELECT count(*)
          FROM pg_policies
          WHERE schemaname = 'public'
            AND tablename = 'image_analysis_requests'
            AND policyname = 'hudby_active_mfa_access'
            AND permissive = 'RESTRICTIVE'
        """)
        assert cur.fetchone()[0] == 1, "Restrictive account/MFA policy is missing"

        cur.execute("""
          INSERT INTO public.image_analysis_requests
            (user_id, request_id, model, analysis_type, prompt, result, status)
          VALUES
            ('10000000-0000-0000-0000-000000000001', 'analysis-a', 'test/vision', 'ocr', 'prompt', 'text', 'completed'),
            ('10000000-0000-0000-0000-000000000002', 'analysis-b', 'test/vision', 'description', 'prompt', 'description', 'completed')
        """)
        cur.execute("""
          UPDATE public.image_generations
          SET status = 'completed_output_unavailable'
          WHERE user_id = '10000000-0000-0000-0000-000000000001'
        """)
        assert cur.rowcount == 1, "New output-unavailable status is not accepted"

claims_a = {"sub": "10000000-0000-0000-0000-000000000001", "hudby_active": True}
claims_b = {"sub": "10000000-0000-0000-0000-000000000002", "hudby_active": True}
claims_inactive = {"sub": "10000000-0000-0000-0000-000000000001", "hudby_active": False}

assert run_as(
    "authenticated",
    claims_a,
    "SELECT request_id FROM public.image_analysis_requests ORDER BY request_id",
) == [("analysis-a",)], "User A can read another user's analysis or cannot read their own"
assert run_as(
    "authenticated",
    claims_b,
    "SELECT request_id FROM public.image_analysis_requests ORDER BY request_id",
) == [("analysis-b",)], "User B can read another user's analysis or cannot read their own"
assert run_as(
    "authenticated",
    claims_inactive,
    "SELECT request_id FROM public.image_analysis_requests",
) == [], "Inactive account was not blocked by restrictive RLS"
run_as(
    "authenticated",
    claims_a,
    "INSERT INTO public.image_analysis_requests (user_id, request_id, model, analysis_type) VALUES ('10000000-0000-0000-0000-000000000001', 'client-write', 'test/vision', 'ocr')",
    expect_allowed=False,
)
assert run_as(
    "service_role",
    {},
    "SELECT request_id FROM public.image_analysis_requests ORDER BY request_id",
) == [("analysis-a",), ("analysis-b",)], "Service role cannot read server-managed analysis records"

print(
    "Image Studio migration checks passed: legacy rows preserved, new status accepted, "
    "analysis RLS isolates users and active accounts, authenticated writes denied, "
    "and service-role access retained."
)
