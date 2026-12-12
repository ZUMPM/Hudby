import os
from pathlib import Path

import psycopg2

connection = psycopg2.connect(
    host=os.environ["PGHOST"],
    port=os.environ["PGPORT"],
    dbname=os.environ["PGDATABASE"],
    user=os.environ["PGUSER"],
    password=os.environ["PGPASSWORD"],
)

migration = Path(
    "supabase/migrations/20261211112246_admin_mcp_registry.sql"
).read_text()

with connection:
    with connection.cursor() as cursor:
        cursor.execute(
            """
            DO $roles$
            BEGIN
              IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
                CREATE ROLE anon NOLOGIN;
              END IF;
              IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
                CREATE ROLE authenticated NOLOGIN;
              END IF;
              IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
                CREATE ROLE service_role NOLOGIN;
              END IF;
            END
            $roles$;
            ALTER ROLE service_role BYPASSRLS;
            GRANT USAGE ON SCHEMA public TO service_role;
            """
        )
        cursor.execute(migration)
        discovery_migration = Path(
            "supabase/migrations/20261211112800_admin_mcp_registry_discovery_metadata.sql"
        ).read_text()
        cursor.execute(discovery_migration)

        cursor.execute(
            """
            SELECT count(*)
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = 'admin_mcp_servers'
              AND column_name IN ('favicon_url', 'server_info', 'discovered_tools', 'inspected_at')
            """
        )
        assert cursor.fetchone()[0] == 4, "MCP discovery metadata columns must exist."

        cursor.execute(
            """
            SELECT relrowsecurity, relforcerowsecurity
            FROM pg_class
            WHERE oid = 'public.admin_mcp_servers'::regclass
            """
        )
        assert cursor.fetchone() == (True, False), "Registry RLS must be enabled."

        cursor.execute(
            """
            SELECT count(*)
            FROM pg_policies
            WHERE schemaname = 'public' AND tablename = 'admin_mcp_servers'
            """
        )
        assert cursor.fetchone()[0] == 0, "Registry must not expose direct client RLS policies."

        cursor.execute(
            """
            SELECT
              has_table_privilege('anon', 'public.admin_mcp_servers', 'SELECT'),
              has_table_privilege('authenticated', 'public.admin_mcp_servers', 'SELECT'),
              has_table_privilege('service_role', 'public.admin_mcp_servers', 'SELECT'),
              has_table_privilege('service_role', 'public.admin_mcp_servers', 'INSERT'),
              has_table_privilege('service_role', 'public.admin_mcp_servers', 'UPDATE'),
              has_table_privilege('service_role', 'public.admin_mcp_servers', 'DELETE')
            """
        )
        assert cursor.fetchone() == (False, False, True, True, True, True), (
            "Registry privileges must be service-role-only."
        )

        cursor.execute("SET ROLE service_role")
        cursor.execute(
            """
            INSERT INTO public.admin_mcp_servers
              (name, category, server_url)
            VALUES ('CI registry test', 'Testing', 'https://example.test/mcp')
            RETURNING id
            """
        )
        server_id = cursor.fetchone()[0]
        cursor.execute(
            "UPDATE public.admin_mcp_servers SET name = 'CI registry updated' WHERE id = %s",
            (server_id,),
        )
        cursor.execute(
            "DELETE FROM public.admin_mcp_servers WHERE id = %s",
            (server_id,),
        )
        cursor.execute("RESET ROLE")

        cursor.execute(
            """
            SELECT indexdef
            FROM pg_indexes
            WHERE schemaname = 'public'
              AND tablename = 'admin_mcp_servers'
              AND indexname = 'admin_mcp_servers_server_url_unique_idx'
            """
        )
        assert cursor.fetchone(), "Registry server URLs must be unique."

        # Platform-managed connector overrides are additive and remain server-only.
        overrides_migration = Path(
            "supabase/migrations/20261212002335_admin_connector_overrides.sql"
        ).read_text()
        cursor.execute(overrides_migration)

        cursor.execute(
            """
            SELECT relrowsecurity, relforcerowsecurity
            FROM pg_class
            WHERE oid = 'public.admin_connector_overrides'::regclass
            """
        )
        assert cursor.fetchone() == (True, False), "Connector override RLS must be enabled."

        cursor.execute(
            """
            SELECT count(*)
            FROM pg_policies
            WHERE schemaname = 'public' AND tablename = 'admin_connector_overrides'
            """
        )
        assert cursor.fetchone()[0] == 0, "Connector overrides must not expose direct client RLS policies."

        cursor.execute(
            """
            SELECT
              has_table_privilege('anon', 'public.admin_connector_overrides', 'SELECT'),
              has_table_privilege('authenticated', 'public.admin_connector_overrides', 'SELECT'),
              has_table_privilege('service_role', 'public.admin_connector_overrides', 'SELECT'),
              has_table_privilege('service_role', 'public.admin_connector_overrides', 'INSERT'),
              has_table_privilege('service_role', 'public.admin_connector_overrides', 'UPDATE'),
              has_table_privilege('service_role', 'public.admin_connector_overrides', 'DELETE')
            """
        )
        assert cursor.fetchone() == (False, False, True, True, True, True), (
            "Connector overrides must be service-role-only."
        )

        cursor.execute("SET ROLE service_role")
        cursor.execute(
            """
            INSERT INTO public.admin_connector_overrides
              (provider_id, name, category, server_url)
            VALUES ('ci-connector', 'CI connector', 'Testing', 'https://example.test/mcp')
            """
        )
        cursor.execute(
            """
            UPDATE public.admin_connector_overrides
            SET description = 'Updated in CI', is_deleted = true
            WHERE provider_id = 'ci-connector'
            """
        )
        cursor.execute(
            "SELECT is_deleted FROM public.admin_connector_overrides WHERE provider_id = 'ci-connector'"
        )
        assert cursor.fetchone() == (True,), "Connector overrides must support persistent soft deletion."
        cursor.execute("DELETE FROM public.admin_connector_overrides WHERE provider_id = 'ci-connector'")

        cursor.execute("SAVEPOINT github_override_guard")
        try:
            cursor.execute(
                """
                INSERT INTO public.admin_connector_overrides
                  (provider_id, name, category, server_url)
                VALUES ('github', 'GitHub', 'Developer Tools', 'https://example.test/mcp')
                """
            )
            raise AssertionError("GitHub must be impossible to manage through connector overrides.")
        except psycopg2.errors.CheckViolation:
            cursor.execute("ROLLBACK TO SAVEPOINT github_override_guard")
        cursor.execute("RELEASE SAVEPOINT github_override_guard")
        cursor.execute("RESET ROLE")

connection.close()
print(
    "Admin MCP registry migration passed: RLS enabled, no direct client policies, "
    "service-role-only access, CRUD operations, and unique server URL index; "
    "platform override RLS, service-role-only access, soft deletion, and GitHub protection."
)
