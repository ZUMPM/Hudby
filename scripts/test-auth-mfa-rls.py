#!/usr/bin/env python3
"""Integration-test the HUDBY Auth hook and restrictive account/MFA RLS migration."""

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

FIXTURE = """
CREATE EXTENSION IF NOT EXISTS pgcrypto;
DO $roles$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'supabase_auth_admin') THEN CREATE ROLE supabase_auth_admin NOLOGIN; END IF;
END
$roles$;
CREATE SCHEMA IF NOT EXISTS auth;
CREATE SCHEMA IF NOT EXISTS storage;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY,
  raw_app_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE auth.mfa_factors (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  factor_type text NOT NULL,
  status text NOT NULL
);
CREATE OR REPLACE FUNCTION auth.uid()
RETURNS uuid LANGUAGE sql STABLE
AS $$ SELECT nullif(current_setting('request.jwt.claims', true)::jsonb->>'sub', '')::uuid $$;
CREATE OR REPLACE FUNCTION auth.jwt()
RETURNS jsonb LANGUAGE sql STABLE
AS $$ SELECT coalesce(nullif(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb) $$;
GRANT EXECUTE ON FUNCTION auth.uid(), auth.jwt() TO PUBLIC;

CREATE TABLE public.code_projects (
  id text PRIMARY KEY,
  created_by_id text NOT NULL,
  mode text NOT NULL DEFAULT 'builder',
  code_files jsonb
);
ALTER TABLE public.code_projects ENABLE ROW LEVEL SECURITY;
CREATE POLICY code_projects_owner_select ON public.code_projects
  FOR SELECT TO authenticated USING (created_by_id = auth.uid()::text);
CREATE POLICY code_projects_owner_insert ON public.code_projects
  FOR INSERT TO authenticated WITH CHECK (created_by_id = auth.uid()::text);
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.code_projects TO authenticated;

CREATE TABLE public.security_probe (id integer PRIMARY KEY, value text NOT NULL);
ALTER TABLE public.security_probe ENABLE ROW LEVEL SECURITY;
CREATE POLICY security_probe_allow ON public.security_probe FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT USAGE ON SCHEMA public TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.security_probe TO authenticated;
INSERT INTO public.security_probe VALUES (1, 'existing row');

CREATE TABLE storage.objects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket_id text NOT NULL,
  name text NOT NULL
);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE POLICY storage_probe_allow ON storage.objects FOR ALL TO authenticated USING (true) WITH CHECK (true);
GRANT USAGE ON SCHEMA storage TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON storage.objects TO authenticated;
INSERT INTO storage.objects(bucket_id, name) VALUES ('chat-attachments', 'fixture/file.txt');

GRANT USAGE ON SCHEMA auth TO authenticated;
"""

USERS = {
    "active": "10000000-0000-0000-0000-000000000001",
    "mfa": "10000000-0000-0000-0000-000000000002",
    "deleted": "10000000-0000-0000-0000-000000000003",
    "banned": "10000000-0000-0000-0000-000000000004",
}

def run_as_authenticated(claims, statement, params=None, expect_allowed=True):
    with psycopg2.connect(**CONNECT) as conn:
        with conn.cursor() as cur:
            cur.execute("SET LOCAL ROLE authenticated")
            cur.execute("SELECT set_config('request.jwt.claims', %s, true)", (json.dumps(claims),))
            try:
                cur.execute(statement, params or ())
                if not expect_allowed:
                    raise AssertionError(f"Expected RLS to deny: {statement}")
                return cur.fetchall() if cur.description else None
            except psycopg2.Error as error:
                if expect_allowed:
                    raise
                if error.pgcode != "42501":
                    raise AssertionError(f"Expected RLS denial 42501, got {error.pgcode}") from error

def expect_sqlstate(claims, statement, params, expected_code):
    with psycopg2.connect(**CONNECT) as conn:
        with conn.cursor() as cur:
            cur.execute("SET LOCAL ROLE authenticated")
            cur.execute("SELECT set_config('request.jwt.claims', %s, true)", (json.dumps(claims),))
            try:
                cur.execute(statement, params)
            except psycopg2.Error as error:
                if error.pgcode != expected_code:
                    raise AssertionError(f"Expected SQLSTATE {expected_code}, got {error.pgcode}") from error
            else:
                raise AssertionError(f"Expected SQLSTATE {expected_code} for SQL: {statement}")


def hook_result(method, email, phone="", amr=None, app_metadata=None):
    event = {
        "user_id": USERS["active"],
        "authentication_method": method,
        "claims": {
            "email": email,
            "phone": phone,
            "amr": amr or [],
            "app_metadata": app_metadata or {},
        },
    }
    with psycopg2.connect(**CONNECT) as conn:
        with conn.cursor() as cur:
            cur.execute("SELECT public.hudby_reject_password_auth(%s::jsonb)", (json.dumps(event),))
            return cur.fetchone()[0]

with psycopg2.connect(**CONNECT) as conn:
    with conn.cursor() as cur:
        cur.execute(FIXTURE)
        cur.execute(
            "INSERT INTO auth.users(id, raw_app_meta_data) VALUES "
            "(%s, '{}'::jsonb), (%s, '{}'::jsonb), (%s, %s::jsonb), (%s, %s::jsonb)",
            (
                USERS["active"], USERS["mfa"], USERS["deleted"],
                json.dumps({"deleted": True}), USERS["banned"],
                json.dumps({"role": "banned"}),
            ),
        )
        cur.execute(
            "INSERT INTO auth.mfa_factors(user_id, factor_type, status) VALUES (%s, 'totp', 'verified')",
            (USERS["mfa"],),
        )
        cur.execute(
            "INSERT INTO public.code_projects(id, created_by_id, mode, code_files) VALUES "
            "(%s, %s, 'code', %s::jsonb), (%s, %s, 'code', %s::jsonb), (%s, %s, 'builder', '[]'::jsonb)",
            (
                "project-active", USERS["active"],
                json.dumps([{"path": "src/App.tsx", "content": "export default function App() {}"}]),
                "project-mfa", USERS["mfa"],
                json.dumps([{"path": "src/App.tsx", "content": "export default function App() {}"}]),
                "project-active-2", USERS["active"],
            ),
        )
        migration_files = list(Path("supabase/migrations").glob("*_hudby_auth_and_mfa_rls.sql"))
        if len(migration_files) != 1:
            raise RuntimeError("Expected exactly one HUDBY Auth/MFA migration file.")
        cur.execute(migration_files[0].read_text())
        workspace_migrations = list(Path("supabase/migrations").glob("*_code_project_workspace_files.sql"))
        if len(workspace_migrations) != 1:
            raise RuntimeError("Expected exactly one Code Project workspace files migration.")
        cur.execute(workspace_migrations[0].read_text())
        cur.execute(
            "INSERT INTO public.code_project_runtime_sessions "
            "(project_id, user_id, created_by_id, sandbox_name, status, install_status, preview_url) "
            "VALUES (%s, %s, %s, %s, 'running', 'ready', %s), (%s, %s, %s, %s, 'running', 'ready', %s)",
            (
                "project-active", USERS["active"], USERS["active"], "hudby-" + "a" * 24, "https://preview-active.example",
                "project-mfa", USERS["mfa"], USERS["mfa"], "hudby-" + "b" * 24, "https://preview-mfa.example",
            ),
        )


# OTP and TOTP are accepted; password, magic link, phone OTP and legacy refresh are rejected.
assert "claims" in hook_result("otp", "user@example.com", amr=[{"method": "otp", "timestamp": 1}])
assert "claims" in hook_result("email/signup", "user@example.com", amr=[{"method": "email/signup", "timestamp": 1}])
assert "claims" in hook_result("totp", "user@example.com", amr=[
    {"method": "totp", "timestamp": 2}, {"method": "otp", "timestamp": 1}
])
assert "claims" in hook_result("token_refresh", "user@example.com", amr=[
    {"method": "totp", "timestamp": 2}, {"method": "otp", "timestamp": 1}
])
assert "claims" in hook_result("email_change", "user@example.com", amr=[{"method": "email_change", "timestamp": 1}])
assert "error" in hook_result("password", "user@example.com", amr=[{"method": "password", "timestamp": 1}])
assert "error" in hook_result("magiclink", "user@example.com", amr=[{"method": "otp", "timestamp": 1}])
assert "error" in hook_result("otp", "", phone="+15551234567", amr=[{"method": "otp", "timestamp": 1}])
assert "error" in hook_result("token_refresh", "user@example.com", amr=[{"method": "password", "timestamp": 1}])
assert "error" in hook_result("otp", "user@example.com", amr=[{"method": "otp", "timestamp": 1}], app_metadata={"role": "banned"})

# An account without TOTP can use AAL1. Enrolled users need AAL2.
active_claims = {"sub": USERS["active"], "aal": "aal1", "email": "active@example.com", "phone": "", "amr": [{"method": "otp", "timestamp": 1}]}
assert run_as_authenticated(active_claims, "SELECT * FROM public.security_probe")
run_as_authenticated(active_claims, "INSERT INTO public.security_probe VALUES (2, 'active')")

mfa_claims = {"sub": USERS["mfa"], "aal": "aal1", "email": "mfa@example.com", "phone": "", "amr": [{"method": "otp", "timestamp": 1}]}
assert run_as_authenticated(mfa_claims, "SELECT * FROM public.security_probe") == []
run_as_authenticated(mfa_claims, "INSERT INTO public.security_probe VALUES (3, 'blocked')", expect_allowed=False)

mfa_aal2_claims = {"sub": USERS["mfa"], "aal": "aal2", "email": "mfa@example.com", "phone": "", "amr": [{"method": "totp", "timestamp": 2}, {"method": "otp", "timestamp": 1}]}
assert run_as_authenticated(mfa_aal2_claims, "SELECT * FROM public.security_probe")
run_as_authenticated(mfa_aal2_claims, "INSERT INTO public.security_probe VALUES (4, 'verified')")

# Deleted and banned accounts are blocked even with previously-issued AAL2 claims.
for key in ("deleted", "banned"):
    claims = {"sub": USERS[key], "aal": "aal2", "email": key + "@example.com", "phone": "", "amr": [{"method": "otp", "timestamp": 1}]}
    assert run_as_authenticated(claims, "SELECT * FROM public.security_probe") == []
    run_as_authenticated(claims, "INSERT INTO public.security_probe VALUES (5, 'blocked')", expect_allowed=False)

# Previously-issued password and phone sessions are denied at the database boundary.
legacy_password_claims = {"sub": USERS["active"], "aal": "aal1", "email": "active@example.com", "phone": "", "amr": [{"method": "password", "timestamp": 1}]}
assert run_as_authenticated(legacy_password_claims, "SELECT * FROM public.security_probe") == []
run_as_authenticated(legacy_password_claims, "INSERT INTO public.security_probe VALUES (6, 'legacy')", expect_allowed=False)
phone_claims = {"sub": USERS["active"], "aal": "aal1", "email": "", "phone": "+15551234567", "amr": [{"method": "otp", "timestamp": 1}]}
assert run_as_authenticated(phone_claims, "SELECT * FROM public.security_probe") == []

# Storage receives the same restrictive account/MFA check without replacing ownership policies.
assert run_as_authenticated(active_claims, "SELECT * FROM storage.objects")
assert run_as_authenticated(mfa_claims, "SELECT * FROM storage.objects") == []
assert run_as_authenticated(mfa_aal2_claims, "SELECT * FROM storage.objects")

with psycopg2.connect(**CONNECT) as conn:
    with conn.cursor() as cur:
        cur.execute("SELECT has_function_privilege('anon', 'private.hudby_user_can_access()', 'EXECUTE')")
        assert cur.fetchone()[0] is False
        cur.execute("SELECT has_function_privilege('authenticated', 'private.hudby_user_can_access()', 'EXECUTE')")
        assert cur.fetchone()[0] is True



# Canonical workspace files remain isolated by both file owner and parent project owner.
assert run_as_authenticated(active_claims, "SELECT path FROM public.code_project_files") == [("src/App.tsx",)]
assert run_as_authenticated(mfa_claims, "SELECT path FROM public.code_project_files") == []
assert run_as_authenticated(mfa_aal2_claims, "SELECT path FROM public.code_project_files") == [("src/App.tsx",)]

# Users cannot create a file under another account's project or reassign file ownership.
run_as_authenticated(
    active_claims,
    "INSERT INTO public.code_project_files(project_id, user_id, path, content) VALUES (%s, %s, %s, %s)",
    ("project-mfa", USERS["active"], "src/Injected.tsx", "malicious"),
    expect_allowed=False,
)
run_as_authenticated(
    active_claims,
    "UPDATE public.code_project_files SET user_id = %s WHERE project_id = %s",
    (USERS["mfa"], "project-active"),
    expect_allowed=False,
)

# A valid owner can create and update their own files.
run_as_authenticated(
    active_claims,
    "INSERT INTO public.code_project_files(project_id, user_id, path, content) VALUES (%s, %s, %s, %s)",
    ("project-active", USERS["active"], "src/Feature.tsx", "export const Feature = true;"),
)
assert run_as_authenticated(
    active_claims,
    "SELECT path FROM public.code_project_files WHERE project_id = %s ORDER BY path",
    ("project-active",),
) == [("src/App.tsx",), ("src/Feature.tsx",)]

# The database rejects unsafe paths, secret files, and oversized source payloads.
def expect_workspace_check_violation(path, content=""):
    with psycopg2.connect(**CONNECT) as conn:
        with conn.cursor() as cur:
            cur.execute("SET LOCAL ROLE authenticated")
            cur.execute("SELECT set_config('request.jwt.claims', %s, true)", (json.dumps(active_claims),))
            try:
                cur.execute(
                    "INSERT INTO public.code_project_files(project_id, user_id, path, content) VALUES (%s, %s, %s, %s)",
                    ("project-active", USERS["active"], path, content),
                )
            except psycopg2.Error as error:
                if error.pgcode != "23514":
                    raise AssertionError(f"Expected workspace CHECK violation, got {error.pgcode}") from error
            else:
                raise AssertionError(f"Unsafe workspace file was accepted: {path}")

expect_workspace_check_violation("../escape.ts")
expect_workspace_check_violation("./src/App.tsx")
expect_workspace_check_violation("src//App.tsx")
expect_workspace_check_violation("src/")
expect_workspace_check_violation(".hudby/start-runtime.sh")
expect_workspace_check_violation(".vercel/project.json")
expect_workspace_check_violation("src/bad\nname.ts")
expect_workspace_check_violation(".env.local")
expect_workspace_check_violation(".ENV.local")
expect_workspace_check_violation(".GIT/config")
expect_workspace_check_violation("NODE_MODULES/pkg/index.js")
expect_workspace_check_violation("src/bad\\nname.ts")
expect_workspace_check_violation("src/bad\\tname.ts")
expect_workspace_check_violation("src/bad\\x7fname.ts")
expect_workspace_check_violation("keys/server.pem")
expect_workspace_check_violation(".npmrc")
expect_workspace_check_violation(".yarnrc.yml")
expect_workspace_check_violation("auth.json")
expect_workspace_check_violation("src/oversized.ts", "x" * 2097153)

with psycopg2.connect(**CONNECT) as conn:
    with conn.cursor() as cur:
        cur.execute("SELECT has_table_privilege('anon', 'public.code_project_files', 'SELECT')")
        assert cur.fetchone()[0] is False
        cur.execute("SELECT has_table_privilege('authenticated', 'public.code_project_files', 'SELECT')")
        assert cur.fetchone()[0] is True
        cur.execute("SELECT count(*) FROM public.code_project_files WHERE project_id = 'project-mfa'")
        assert cur.fetchone()[0] == 1


# Runtime session metadata is owner-readable; writes are only possible through
# the MFA-aware RPCs, and one active sandbox is allowed per account.
assert run_as_authenticated(active_claims, "SELECT project_id FROM public.code_project_runtime_sessions ORDER BY project_id") == [("project-active",)]
assert run_as_authenticated(mfa_claims, "SELECT project_id FROM public.code_project_runtime_sessions") == []
assert run_as_authenticated(mfa_aal2_claims, "SELECT project_id FROM public.code_project_runtime_sessions") == [("project-mfa",)]
run_as_authenticated(active_claims, "UPDATE public.code_project_runtime_sessions SET status = 'stopped' WHERE project_id = 'project-active'", expect_allowed=False)
assert run_as_authenticated(
    active_claims,
    "SELECT project_id FROM public.claim_code_project_runtime_session(%s, %s)",
    ("project-active", "hudby-" + "c" * 24),
) == [("project-active",)]
expect_sqlstate(
    active_claims,
    "SELECT project_id FROM public.claim_code_project_runtime_session(%s, %s)",
    ("project-active-2", "hudby-" + "d" * 24),
    "53300",
)
assert run_as_authenticated(
    active_claims,
    "SELECT project_id FROM public.update_code_project_runtime_session(%s, %s, %s, %s, %s)",
    ("project-active", "stopped", None, None, None),
) == [("project-active",)]
assert run_as_authenticated(
    active_claims,
    "SELECT project_id FROM public.claim_code_project_runtime_session(%s, %s)",
    ("project-active-2", "hudby-" + "d" * 24),
) == [("project-active-2",)]
run_as_authenticated(
    mfa_claims,
    "SELECT project_id FROM public.claim_code_project_runtime_session(%s, %s)",
    ("project-mfa", "hudby-" + "e" * 24),
    expect_allowed=False,
)
assert run_as_authenticated(
    mfa_aal2_claims,
    "SELECT project_id FROM public.claim_code_project_runtime_session(%s, %s)",
    ("project-mfa", "hudby-" + "e" * 24),
) == [("project-mfa",)]
run_as_authenticated(
    active_claims,
    "SELECT project_id FROM public.claim_code_project_runtime_session(%s, %s)",
    ("project-mfa", "hudby-" + "f" * 24),
    expect_allowed=False,
)

# Runtime session RPCs reject cross-account updates and invalid caller-supplied state.
expect_sqlstate(
    active_claims,
    "SELECT project_id FROM public.update_code_project_runtime_session(%s, %s, %s, %s, %s)",
    ("project-mfa", "stopped", None, None, None),
    "42501",
)
expect_sqlstate(
    active_claims,
    "SELECT project_id FROM public.update_code_project_runtime_session(%s, %s, %s, %s, %s)",
    ("project-active", "unknown", None, None, None),
    "23514",
)
expect_sqlstate(
    active_claims,
    "SELECT project_id FROM public.claim_code_project_runtime_session(%s, %s)",
    ("project-active", "not-a-hudby-sandbox"),
    "22023",
)
with psycopg2.connect(**CONNECT) as conn:
    with conn.cursor() as cur:
        cur.execute("SELECT has_table_privilege('authenticated', 'public.code_project_runtime_sessions', 'SELECT')")
        assert cur.fetchone()[0] is True
        cur.execute("SELECT has_table_privilege('authenticated', 'public.code_project_runtime_sessions', 'UPDATE')")
        assert cur.fetchone()[0] is False
        cur.execute("SELECT has_table_privilege('anon', 'public.code_project_runtime_sessions', 'SELECT')")
        assert cur.fetchone()[0] is False
        cur.execute("SELECT has_function_privilege('authenticated', 'public.claim_code_project_runtime_session(text,text)', 'EXECUTE')")
        assert cur.fetchone()[0] is True
        cur.execute("SELECT has_function_privilege('anon', 'public.claim_code_project_runtime_session(text,text)', 'EXECUTE')")
        assert cur.fetchone()[0] is False
        cur.execute("SELECT indexdef FROM pg_indexes WHERE schemaname = 'public' AND indexname = 'code_project_runtime_sessions_one_active_per_user_idx'")
        active_index = cur.fetchone()
        assert active_index and "UNIQUE INDEX" in active_index[0] and "status" in active_index[0]

print("Auth/MFA RLS, canonical workspace files, and runtime session isolation integration tests passed.")

