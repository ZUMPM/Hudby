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
    "supabase/migrations/20261129042000_admin_console_security_and_indexes.sql"
).read_text()

try:
    with connection.cursor() as cur:
        cur.execute("""
        DROP TABLE IF EXISTS public.audit_logs, public.payments, public.transactions,
          public.usage_records, public.api_requests, public.wallets, core.users CASCADE;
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
        CREATE SCHEMA IF NOT EXISTS core;
        CREATE SCHEMA IF NOT EXISTS extensions;
        CREATE TABLE core.users (
          id uuid PRIMARY KEY,
          email text,
          full_name text,
          role text,
          deleted boolean,
          created_date timestamptz DEFAULT now()
        );
        CREATE TABLE public.audit_logs (
          id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
          created_date timestamptz DEFAULT now(),
          updated_date timestamptz DEFAULT now(),
          severity text DEFAULT 'info',
          metadata jsonb,
          target_type text,
          action text,
          description text,
          target_id text,
          actor_email text,
          actor_id text,
          ip_address text,
          category text
        );
        CREATE TABLE public.payments (id text, user_id text, created_date timestamptz);
        CREATE TABLE public.wallets (
          id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
          user_id text,
          balance numeric DEFAULT 0,
          reserved numeric DEFAULT 0,
          currency text DEFAULT 'USD',
          total_credits numeric DEFAULT 0,
          total_spent numeric DEFAULT 0,
          updated_date timestamptz DEFAULT now()
        );
        CREATE UNIQUE INDEX wallets_user_id_test_unique ON public.wallets (user_id) WHERE user_id IS NOT NULL;
        CREATE TABLE public.transactions (
          id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
          user_id text,
          created_date timestamptz DEFAULT now(),
          amount numeric,
          type text,
          status text,
          description text,
          balance_after numeric,
          metadata jsonb
        );
        CREATE TABLE public.usage_records (id text, user_id text, created_date timestamptz);
        CREATE TABLE public.api_requests (id text, user_id text, created_date timestamptz);
        ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
        GRANT ALL ON public.audit_logs TO anon, authenticated, service_role;
        GRANT SELECT (action), INSERT (action), UPDATE (action), REFERENCES (action)
          ON public.audit_logs TO anon, authenticated, service_role;
        CREATE POLICY audit_logs_create ON public.audit_logs FOR INSERT TO public WITH CHECK (false);
        CREATE POLICY audit_logs_read ON public.audit_logs FOR SELECT TO public USING (true);
        CREATE POLICY audit_logs_update ON public.audit_logs FOR UPDATE TO public USING (true) WITH CHECK (true);
        CREATE POLICY audit_logs_delete ON public.audit_logs FOR DELETE TO public USING (true);
        """)
        cur.execute(migration)
        cur.execute("""
          SELECT
            has_table_privilege('anon', 'public.audit_logs', 'SELECT'),
            has_table_privilege('anon', 'public.audit_logs', 'INSERT'),
            has_table_privilege('anon', 'public.audit_logs', 'DELETE'),
            has_table_privilege('anon', 'public.audit_logs', 'TRUNCATE'),
            has_table_privilege('authenticated', 'public.audit_logs', 'SELECT'),
            has_table_privilege('authenticated', 'public.audit_logs', 'UPDATE'),
            has_table_privilege('service_role', 'public.audit_logs', 'SELECT'),
            has_table_privilege('service_role', 'public.audit_logs', 'INSERT'),
            has_table_privilege('service_role', 'public.audit_logs', 'UPDATE'),
            has_table_privilege('service_role', 'public.audit_logs', 'DELETE'),
            has_table_privilege('service_role', 'public.audit_logs', 'TRUNCATE')
        """)
        grants = cur.fetchone()
        assert grants == (False, False, False, False, False, False, True, True, False, False, False), (
            f"Unexpected audit_logs grants: {grants}"
        )
        cur.execute("""
          SELECT count(*)
          FROM pg_attribute AS a
          CROSS JOIN LATERAL aclexplode(a.attacl) AS acl
          WHERE a.attrelid = 'public.audit_logs'::regclass
            AND a.attnum > 0
            AND NOT a.attisdropped
            AND acl.grantee IN (
              0,
              (SELECT oid FROM pg_roles WHERE rolname = 'anon'),
              (SELECT oid FROM pg_roles WHERE rolname = 'authenticated'),
              (SELECT oid FROM pg_roles WHERE rolname = 'service_role')
            )
        """)
        column_acl_count = cur.fetchone()[0]
        assert column_acl_count == 0, (
            f"Unexpected residual audit_logs column grants: {column_acl_count}"
        )
        cur.execute("""
          SELECT count(*) FROM pg_indexes
          WHERE (schemaname = 'core' AND tablename = 'users'
                 AND indexname IN ('core_users_created_date_admin_idx',
                                   'core_users_deleted_role_admin_idx',
                                   'core_users_email_trgm_admin_idx',
                                   'core_users_full_name_trgm_admin_idx',
                                   'core_users_role_admin_idx'))
             OR (schemaname = 'public' AND indexname IN (
                 'audit_logs_category_created_admin_idx',
                 'audit_logs_target_created_admin_idx',
                 'payments_user_created_admin_idx',
                 'transactions_user_created_admin_idx',
                 'usage_records_user_created_admin_idx',
                 'api_requests_user_created_admin_idx',
                 'usage_records_created_date_admin_idx',
                 'api_requests_created_date_admin_idx'))
        """)
        assert cur.fetchone()[0] == 13, "One or more admin query indexes were not created"
        cur.execute("""
          SELECT count(*) FROM pg_policies
          WHERE schemaname = 'public' AND tablename = 'audit_logs'
            AND policyname IN ('audit_logs_create','audit_logs_read',
                               'audit_logs_update','audit_logs_delete')
        """)
        assert cur.fetchone()[0] == 0, "Legacy broad audit policies remain"
        cur.execute("""
          SELECT
            has_function_privilege('anon', 'public.admin_adjust_wallet_credits(text,numeric,text,text)', 'EXECUTE'),
            has_function_privilege('authenticated', 'public.admin_adjust_wallet_credits(text,numeric,text,text)', 'EXECUTE'),
            has_function_privilege('service_role', 'public.admin_adjust_wallet_credits(text,numeric,text,text)', 'EXECUTE'),
            position('account.credits_adjusted' in pg_get_functiondef('public.admin_adjust_wallet_credits(text,numeric,text,text)'::regprocedure)) > 0
        """)
        rpc_checks = cur.fetchone()
        assert rpc_checks == (False, False, True, True), f"Unexpected credit RPC permissions/audit: {rpc_checks}"
        cur.execute("""
          SELECT public.admin_adjust_wallet_credits('test-user', 250, 'QA adjustment', 'test-admin')
        """)
        adjustment = cur.fetchone()[0]
        assert adjustment['success'] is True, f"Credit RPC failed: {adjustment}"
        cur.execute("""
          SELECT
            (SELECT balance FROM public.wallets WHERE user_id = 'test-user'),
            (SELECT count(*) FROM public.transactions WHERE user_id = 'test-user' AND type = 'manual_adjustment'),
            (SELECT count(*) FROM public.audit_logs WHERE category = 'admin' AND action = 'account.credits_adjusted' AND target_id = 'test-user')
        """)
        wallet_balance, transaction_count, audit_count = cur.fetchone()
        assert (wallet_balance, transaction_count, audit_count) == (250, 1, 1), "Credit update, transaction and audit must commit together"

        # Force the audit insert to fail and prove the preceding wallet and
        # transaction writes are rolled back by the same database transaction.
        cur.execute("""
          CREATE FUNCTION public.fail_admin_credit_audit_for_test()
          RETURNS trigger
          LANGUAGE plpgsql
          AS $hudby_test$
          BEGIN
            IF NEW.action = 'account.credits_adjusted' AND NEW.target_id = 'rollback-user' THEN
              RAISE EXCEPTION 'simulated audit insert failure';
            END IF;
            RETURN NEW;
          END;
          $hudby_test$;
          CREATE TRIGGER fail_admin_credit_audit_for_test
          BEFORE INSERT ON public.audit_logs
          FOR EACH ROW EXECUTE FUNCTION public.fail_admin_credit_audit_for_test();
          INSERT INTO public.wallets (user_id, balance, reserved, currency, total_credits, total_spent)
          VALUES ('rollback-user', 500, 0, 'USD', 500, 0);
          SAVEPOINT before_failed_credit_audit;
        """)
        audit_failed = False
        try:
            cur.execute("""
              SELECT public.admin_adjust_wallet_credits(
                'rollback-user', 250, 'Should roll back', 'test-admin'
              )
            """)
        except psycopg2.Error:
            audit_failed = True
            cur.execute("ROLLBACK TO SAVEPOINT before_failed_credit_audit")
        assert audit_failed, "The injected audit failure should abort the credit adjustment"
        cur.execute("""
          SELECT
            (SELECT balance FROM public.wallets WHERE user_id = 'rollback-user'),
            (SELECT count(*) FROM public.transactions WHERE user_id = 'rollback-user' AND type = 'manual_adjustment'),
            (SELECT count(*) FROM public.audit_logs WHERE category = 'admin' AND action = 'account.credits_adjusted' AND target_id = 'rollback-user')
        """)
        rollback_balance, rollback_transactions, rollback_audits = cur.fetchone()
        assert (rollback_balance, rollback_transactions, rollback_audits) == (500, 0, 0), (
            "An audit failure must roll back wallet and transaction writes"
        )
        print("Admin console migration checks passed: audit log is service-role-only; all 13 indexes exist; credit adjustment and audit are atomic, including rollback on audit failure.")

finally:
    connection.rollback()
    connection.close()
