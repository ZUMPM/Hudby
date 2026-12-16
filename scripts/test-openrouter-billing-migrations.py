import concurrent.futures
import os
import threading
from pathlib import Path

import psycopg2
from psycopg2.extras import RealDictCursor

base = {
    "host": os.environ["PGHOST"],
    "port": os.environ["PGPORT"],
    "user": os.environ["PGUSER"],
    "password": os.environ["PGPASSWORD"],
}

admin = psycopg2.connect(dbname="postgres", **base)
admin.autocommit = True
with admin.cursor() as cur:
    cur.execute("DROP DATABASE IF EXISTS hudby_openrouter_billing_test WITH (FORCE)")
    cur.execute("CREATE DATABASE hudby_openrouter_billing_test")
admin.close()

conn = psycopg2.connect(dbname="hudby_openrouter_billing_test", **base)
conn.autocommit = True
with conn.cursor(cursor_factory=RealDictCursor) as cur:
    cur.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
    cur.execute("""
      DO $roles$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN; END IF;
      END
      $roles$;
    """)
    cur.execute("""
        CREATE TABLE public.wallets (
          id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
          user_id text UNIQUE NOT NULL,
          balance numeric NOT NULL DEFAULT 0,
          reserved numeric NOT NULL DEFAULT 0,
          total_spent numeric NOT NULL DEFAULT 0,
          updated_date timestamptz NOT NULL DEFAULT now()
        );
        CREATE TABLE public.openrouter_credit_reservations (
          request_id text PRIMARY KEY,
          user_id text NOT NULL,
          reserved_cents numeric NOT NULL,
          status text NOT NULL,
          created_at timestamptz NOT NULL DEFAULT now(),
          updated_at timestamptz NOT NULL DEFAULT now()
        );
        CREATE TABLE public.usage_records (
          id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
          user_id text NOT NULL,
          source text,
          model text,
          provider text,
          input_tokens numeric,
          output_tokens numeric,
          total_tokens numeric,
          provider_cost_cents numeric,
          customer_charge_cents numeric,
          status text,
          request_id text,
          latency_ms numeric
        );
        CREATE TABLE public.transactions (
          id text PRIMARY KEY DEFAULT gen_random_uuid()::text,
          user_id text NOT NULL,
          usage_record_id text,
          reference text,
          amount numeric,
          metadata jsonb,
          provider text,
          balance_after numeric,
          description text,
          type text,
          status text
        );
        CREATE TABLE public.image_analysis_requests (request_id text PRIMARY KEY);
        CREATE TABLE public.image_generations (request_id text PRIMARY KEY);
        CREATE TABLE public.video_generations (request_id text PRIMARY KEY);
        CREATE TABLE public.audio_generations (request_id text PRIMARY KEY);
        CREATE FUNCTION public.release_openrouter_credits(p_user_id text, p_request_id text)
        RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER
        AS $stub$ BEGIN RETURN jsonb_build_object('released', true); END; $stub$;
        CREATE FUNCTION public.settle_openrouter_image_usage(text,text,numeric,numeric,numeric,text,text,numeric)
        RETURNS jsonb LANGUAGE sql AS $stub$ SELECT '{}'::jsonb $stub$;
        CREATE FUNCTION public.settle_openrouter_video_usage(text,text,numeric,numeric,numeric,text,text,numeric)
        RETURNS jsonb LANGUAGE sql AS $stub$ SELECT '{}'::jsonb $stub$;
        CREATE FUNCTION public.settle_openrouter_audio_usage(text,text,numeric,numeric,numeric,text,text,numeric,numeric,numeric,numeric,text,boolean,text,numeric,numeric,numeric)
        RETURNS jsonb LANGUAGE sql AS $stub$ SELECT '{}'::jsonb $stub$;
    """)

    cur.execute(Path("supabase/migrations/20261209214719_reject_zero_charge_openrouter_usage.sql").read_text())
    cur.execute(Path("supabase/migrations/20261209214723_release_stale_orphan_openrouter_reservations.sql").read_text())

    for signature, security_definer in (
        ("public.reconcile_stale_openrouter_reservations(text)", True),
        ("public.reserve_openrouter_credits(text,text,numeric)", True),
        ("public.release_openrouter_credits(text,text)", True),
        ("public.settle_openrouter_usage(text,text,numeric,numeric,numeric,text,text,text,numeric,numeric,numeric,numeric,text,boolean,text,numeric,numeric,numeric)", False),
        ("public.settle_openrouter_image_usage(text,text,numeric,numeric,numeric,text,text,numeric)", False),
        ("public.settle_openrouter_video_usage(text,text,numeric,numeric,numeric,text,text,numeric)", False),
        ("public.settle_openrouter_audio_usage(text,text,numeric,numeric,numeric,text,text,numeric,numeric,numeric,numeric,text,boolean,text,numeric,numeric,numeric)", False),
    ):
        cur.execute(
            "SELECT has_function_privilege('anon', %s::regprocedure, 'EXECUTE') AS anon_exec, "
            "has_function_privilege('authenticated', %s::regprocedure, 'EXECUTE') AS authenticated_exec, "
            "has_function_privilege('service_role', %s::regprocedure, 'EXECUTE') AS service_exec, "
            "(SELECT prosecdef FROM pg_proc WHERE oid = %s::regprocedure) AS security_definer",
            (signature, signature, signature, signature),
        )
        privileges = tuple(cur.fetchone().values())
        assert privileges == (False, False, True, security_definer), (signature, privileges)

    for row in (
        ("user-integrity", "chat", 1, 0, 0, "failed", "positive-provider-cost-zero-charge"),
        ("user-integrity", "chat", 0, 0, 20, "failed", "tokens-zero-provider-cost"),
        ("user-integrity", "image", 0, 0, 0, "success", "zero-cost-image-success"),
        ("user-integrity", "video", 0, 0, 0, "success", "zero-cost-video-success"),
        ("user-integrity", "voice_audio", 0, 0, 0, "success", "zero-cost-audio-success"),
    ):
        user_id, source, provider_cost, customer_charge, total_tokens, status, request_id = row
        try:
            cur.execute("""
              INSERT INTO public.usage_records(
                user_id,source,model,provider,input_tokens,output_tokens,total_tokens,
                provider_cost_cents,customer_charge_cents,status,request_id
              ) VALUES (%s,%s,'test-model','openrouter',0,0,%s,%s,%s,%s,%s)
            """, (user_id, source, total_tokens, provider_cost, customer_charge, status, request_id))
        except psycopg2.Error:
            pass
        else:
            raise AssertionError(f"OpenRouter usage integrity trigger accepted invalid row: {row}")

    cur.execute("""
      INSERT INTO public.usage_records(
        user_id,source,model,provider,input_tokens,output_tokens,total_tokens,
        provider_cost_cents,customer_charge_cents,status,request_id
      ) VALUES ('user-integrity','image','test-model','openrouter',0,0,0,1,5,'success','valid-image-charge')
    """)

    cur.execute("INSERT INTO public.wallets(user_id,balance,reserved) VALUES ('user-1',600,575),('user-2',100,50),('user-3',0,250)")
    cur.execute("""
      INSERT INTO public.openrouter_credit_reservations(request_id,user_id,reserved_cents,status,created_at)
      VALUES ('zero-balance-orphan','user-3',250,'reserved',now()-interval '1 hour')
    """)
    cur.execute("SELECT public.reconcile_stale_openrouter_reservations('user-3') AS result")
    zero_balance_recovery = cur.fetchone()["result"]
    assert zero_balance_recovery["released_count"] == 1, zero_balance_recovery
    assert zero_balance_recovery["balance_cents"] == 250, zero_balance_recovery
    cur.execute("SELECT balance,reserved FROM public.wallets WHERE user_id='user-3'")
    assert tuple(cur.fetchone().values()) == (250, 0), "Zero-balance wallets must recover stale orphan holds"
    cur.execute("""
      INSERT INTO public.openrouter_credit_reservations(request_id,user_id,reserved_cents,status,created_at)
      VALUES
        ('orphan-1','user-1',300,'reserved',now()-interval '1 hour'),
        ('video-1','user-1',100,'reserved',now()-interval '1 hour'),
        ('usage-1','user-1',100,'reserved',now()-interval '1 hour'),
        ('image-analysis-1','user-1',75,'reserved',now()-interval '1 hour'),
        ('user2-orphan','user-2',50,'reserved',now()-interval '1 hour')
    """)
    cur.execute("INSERT INTO public.video_generations(request_id) VALUES ('video-1')")
    cur.execute("INSERT INTO public.image_analysis_requests(request_id) VALUES ('image-analysis-1')")
    cur.execute("""
      INSERT INTO public.usage_records(user_id,provider,request_id,status)
      VALUES ('user-1','openrouter','usage-1','failed')
    """)

    cur.execute("SELECT public.reserve_openrouter_credits('user-1','fresh-1',200) AS result")
    reservation = cur.fetchone()["result"]
    assert reservation["reserved"] is True, reservation
    assert reservation["expired_reservations_released_count"] == 1, reservation
    assert reservation["expired_reservations_released_cents"] == 300, reservation

    cur.execute("SELECT balance,reserved FROM public.wallets WHERE user_id='user-1'")
    assert tuple(cur.fetchone().values()) == (700, 475), "Only the orphan hold should be released before the new hold"

    cur.execute("""
      SELECT request_id,status FROM public.openrouter_credit_reservations
      WHERE request_id IN ('orphan-1','video-1','usage-1','image-analysis-1','user2-orphan')
      ORDER BY request_id
    """)
    states = {row["request_id"]: row["status"] for row in cur.fetchall()}
    assert states == {
        "orphan-1": "released",
        "usage-1": "reserved",
        "image-analysis-1": "reserved",
        "user2-orphan": "reserved",
        "video-1": "reserved",
    }, states

    settle_sql = """
      SELECT public.settle_openrouter_usage(
        %s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s,%s
      ) AS result
    """
    settle_args = (
        "user-1", "fresh-1", 200, 25, 2.5, "chat", "openrouter/auto",
        "amazon/ergo-1.0", 80, 20, 100, 1200, "generation-1", False,
        "OpenRouter test generation", 80, 0, 20,
    )
    cur.execute(settle_sql, settle_args)
    settled = cur.fetchone()["result"]
    assert settled["customer_charge_cents"] == 25, settled
    assert settled["already_settled"] is False, settled

    cur.execute("SELECT balance,reserved,total_spent FROM public.wallets WHERE user_id='user-1'")
    wallet = cur.fetchone()
    assert tuple(wallet.values()) == (875, 275, 25), wallet

    cur.execute(settle_sql, settle_args)
    replay = cur.fetchone()["result"]
    assert replay["already_settled"] is True, replay
    cur.execute("SELECT balance,reserved,total_spent FROM public.wallets WHERE user_id='user-1'")
    assert tuple(cur.fetchone().values()) == (875, 275, 25), "Idempotent settlement charged twice"

    cur.execute("SELECT public.reserve_openrouter_credits('user-1','zero-charge',50)")
    cur.execute("SELECT balance,reserved FROM public.wallets WHERE user_id='user-1'")
    before_wallet = tuple(cur.fetchone().values())
    try:
        cur.execute(settle_sql, (
            "user-1", "zero-charge", 50, 0, 5, "chat", "openrouter/auto",
            "amazon/ergo-1.0", 80, 20, 100, 1200, "generation-zero-charge", False,
            "Must reject zero customer charge", 80, 0, 20,
        ))
    except psycopg2.Error:
        conn.rollback()
    else:
        raise AssertionError("Positive provider cost was accepted with a zero customer charge")
    cur.execute("SELECT balance,reserved FROM public.wallets WHERE user_id='user-1'")
    assert tuple(cur.fetchone().values()) == before_wallet, "Rejected zero-charge settlement mutated the wallet"

    cur.execute("SELECT public.reserve_openrouter_credits('user-1','zero-provider-cost',50)")
    cur.execute("SELECT balance,reserved FROM public.wallets WHERE user_id='user-1'")
    before_wallet = tuple(cur.fetchone().values())
    try:
        cur.execute(settle_sql, (
            "user-1", "zero-provider-cost", 50, 10, 0, "chat", "openrouter/auto",
            "amazon/ergo-1.0", 80, 20, 100, 1200, "generation-zero-provider-cost", False,
            "Must reject tokens at zero provider cost", 80, 0, 20,
        ))
    except psycopg2.Error:
        conn.rollback()
    else:
        raise AssertionError("Token usage was accepted with zero provider cost")
    cur.execute("SELECT balance,reserved FROM public.wallets WHERE user_id='user-1'")
    assert tuple(cur.fetchone().values()) == before_wallet, "Rejected zero-cost settlement mutated the wallet"

    try:
        cur.execute(settle_sql, (
            "user-2", "missing-reservation", 50, 10, 1, "chat", "openrouter/auto",
            "amazon/ergo-1.0", 80, 20, 100, 1200, "generation-missing", False,
            "Must reject missing reservation", 80, 0, 20,
        ))
    except psycopg2.Error:
        conn.rollback()
    else:
        raise AssertionError("Settlement was accepted without its exact request reservation")

print("OpenRouter billing migration checks passed: orphan expiry, Studio/usage protection, account isolation, exact reservation, positive-cost charging, idempotency, and zero-charge rejection.")
conn.close()

admin = psycopg2.connect(dbname="postgres", **base)
admin.autocommit = True
with admin.cursor() as cur:
    cur.execute("DROP DATABASE hudby_openrouter_billing_test WITH (FORCE)")
admin.close()


# Exercise the separate model-verification ledger and its hard cumulative budget.
admin = psycopg2.connect(dbname="postgres", **base)
admin.autocommit = True
with admin.cursor() as cur:
    cur.execute("DROP DATABASE IF EXISTS hudby_model_health_test WITH (FORCE)")
    cur.execute("CREATE DATABASE hudby_model_health_test")
admin.close()

health_conn = psycopg2.connect(dbname="hudby_model_health_test", **base)
health_conn.autocommit = True
with health_conn.cursor() as cur:
    cur.execute("CREATE EXTENSION IF NOT EXISTS pgcrypto")
    cur.execute("""
      DO $roles$
      BEGIN
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
        IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
      END
      $roles$;
    """)
    cur.execute("ALTER ROLE service_role BYPASSRLS")
    cur.execute(Path("supabase/migrations/20261216221559_20261216150000_openrouter_model_health_verification.sql").read_text())
    for signature in (
        "public.reserve_openrouter_model_health_test(text,numeric)",
        "public.finish_openrouter_model_health_test(uuid,text,numeric,text,text,text,integer)",
    ):
        cur.execute(
            "SELECT has_function_privilege('anon', %s::regprocedure, 'EXECUTE'), "
            "has_function_privilege('authenticated', %s::regprocedure, 'EXECUTE'), "
            "has_function_privilege('service_role', %s::regprocedure, 'EXECUTE'), "
            "(SELECT prosecdef FROM pg_proc WHERE oid = %s::regprocedure)",
            (signature, signature, signature, signature),
        )
        assert tuple(cur.fetchone()) == (False, False, True, False), (signature, cur.fetchone())
    cur.execute("""
      SELECT
        (SELECT relrowsecurity FROM pg_class WHERE oid='public.openrouter_model_health_budget'::regclass),
        (SELECT relrowsecurity FROM pg_class WHERE oid='public.openrouter_model_health_test_runs'::regclass),
        (SELECT relrowsecurity FROM pg_class WHERE oid='public.openrouter_model_health_checks'::regclass)
    """)
    assert tuple(cur.fetchone()) == (True, True, True), "Model health tables must have RLS enabled"

def reserve_health(model_id, amount, barrier=None):
    if barrier:
        barrier.wait(timeout=10)
    with psycopg2.connect(dbname="hudby_model_health_test", **base) as conn:
        with conn.cursor() as cur:
            cur.execute("SET ROLE service_role")
            cur.execute(
                "SELECT public.reserve_openrouter_model_health_test(%s,%s)",
                (model_id, amount),
            )
            return cur.fetchone()[0]

# Two concurrent reservations may not collectively exceed the $0.25 ledger.
barrier = threading.Barrier(2)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
    futures = [
        executor.submit(reserve_health, "vendor/model-a", 0.15, barrier),
        executor.submit(reserve_health, "vendor/model-b", 0.15, barrier),
    ]
    reservation_ids = [future.result(timeout=20) for future in futures]
assert sum(value is not None for value in reservation_ids) == 1, reservation_ids

successful_run = next(value for value in reservation_ids if value is not None)
with psycopg2.connect(dbname="hudby_model_health_test", **base) as conn:
    with conn.cursor() as cur:
        cur.execute("SET ROLE service_role")
        cur.execute(
            "SELECT model_id FROM public.openrouter_model_health_test_runs WHERE id=%s",
            (successful_run,),
        )
        successful_model = cur.fetchone()[0]
        cur.execute(
            "SELECT public.finish_openrouter_model_health_test(%s,'passed',0.0001,%s,NULL,NULL,10)",
            (successful_run, successful_model),
        )
        cur.execute(
            "SELECT hard_limit_usd,reserved_usd,actual_cost_usd FROM public.openrouter_model_health_budget WHERE id=1"
        )
        budget = cur.fetchone()
        assert tuple(float(value) for value in budget) == (0.25, 0, 0.0001), budget
        cur.execute("SELECT status FROM public.openrouter_model_health_checks WHERE model_id=%s", (successful_model,))
        assert cur.fetchone() == ("passed",), "Successful model verification was not persisted"

# The same model cannot be reserved concurrently twice.
barrier = threading.Barrier(2)
with concurrent.futures.ThreadPoolExecutor(max_workers=2) as executor:
    futures = [
        executor.submit(reserve_health, "vendor/model-c", 0.01, barrier),
        executor.submit(reserve_health, "vendor/model-c", 0.01, barrier),
    ]
    duplicate_reservations = [future.result(timeout=20) for future in futures]
assert sum(value is not None for value in duplicate_reservations) == 1, duplicate_reservations

health_conn.close()
admin = psycopg2.connect(dbname="postgres", **base)
admin.autocommit = True
with admin.cursor() as cur:
    cur.execute("DROP DATABASE hudby_model_health_test WITH (FORCE)")
admin.close()
print("OpenRouter model verification migration checks passed: RLS and RPC permissions, serialized reservations, cumulative $0.25 cap, and persisted pass state.")
