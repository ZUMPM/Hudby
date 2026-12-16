create table if not exists public.openrouter_model_health_budget (
  id smallint primary key check (id = 1),
  hard_limit_usd numeric(12, 8) not null check (hard_limit_usd > 0),
  reserved_usd numeric(12, 8) not null default 0 check (reserved_usd >= 0),
  actual_cost_usd numeric(12, 8) not null default 0 check (actual_cost_usd >= 0),
  updated_at timestamptz not null default now()
);

insert into public.openrouter_model_health_budget (id, hard_limit_usd)
values (1, 0.25)
on conflict (id) do update set hard_limit_usd = least(public.openrouter_model_health_budget.hard_limit_usd, 0.25);

create table if not exists public.openrouter_model_health_test_runs (
  id uuid primary key default gen_random_uuid(),
  model_id text not null,
  reserved_usd numeric(12, 8) not null check (reserved_usd > 0),
  actual_cost_usd numeric(12, 8) not null default 0 check (actual_cost_usd >= 0),
  status text not null default 'reserved' check (status in ('reserved', 'passed', 'failed', 'indeterminate')),
  error_code text,
  created_at timestamptz not null default now(),
  completed_at timestamptz
);

create table if not exists public.openrouter_model_health_checks (
  model_id text primary key,
  status text not null check (status in ('passed', 'failed', 'indeterminate')),
  tested_at timestamptz not null default now(),
  response_model text,
  error_code text,
  error_message text,
  latency_ms integer,
  actual_cost_usd numeric(12, 8) not null default 0
);

create index if not exists openrouter_model_health_checks_tested_at_idx on public.openrouter_model_health_checks (tested_at desc);
create index if not exists openrouter_model_health_test_runs_status_idx on public.openrouter_model_health_test_runs (status, created_at);

alter table public.openrouter_model_health_budget enable row level security;
alter table public.openrouter_model_health_test_runs enable row level security;
alter table public.openrouter_model_health_checks enable row level security;

revoke all on public.openrouter_model_health_budget from anon, authenticated;
revoke all on public.openrouter_model_health_test_runs from anon, authenticated;
revoke all on public.openrouter_model_health_checks from anon, authenticated;
grant all on public.openrouter_model_health_budget to service_role;
grant all on public.openrouter_model_health_test_runs to service_role;
grant all on public.openrouter_model_health_checks to service_role;

create or replace function public.reserve_openrouter_model_health_test(
  p_model_id text,
  p_reserved_usd numeric
) returns uuid
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_budget public.openrouter_model_health_budget%rowtype;
  v_run_id uuid;
  v_expired_reserved numeric(12, 8) := 0;
begin
  if p_model_id is null or length(btrim(p_model_id)) = 0
     or p_reserved_usd is null or p_reserved_usd <= 0 or p_reserved_usd > 0.25 then
    raise exception 'Invalid model test reservation';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_model_id)::bigint);
  if exists (select 1 from public.openrouter_model_health_test_runs where model_id = left(p_model_id, 200) and status = 'reserved') then
    return null;
  end if;

  select * into v_budget
  from public.openrouter_model_health_budget
  where id = 1
  for update;

  if not found then
    raise exception 'Model health test budget is not configured';
  end if;

  -- A crashed Edge Function must not leave budget permanently reserved.
  -- Expire abandoned probes after two minutes and conservatively account
  -- their full reservation before allowing another test.
  with expired_runs as (
    update public.openrouter_model_health_test_runs
    set status = 'indeterminate',
        actual_cost_usd = reserved_usd,
        error_code = 'reservation_expired',
        completed_at = now()
    where status = 'reserved'
      and created_at < now() - interval '2 minutes'
    returning reserved_usd
  )
  select coalesce(sum(reserved_usd), 0)
  into v_expired_reserved
  from expired_runs;

  if v_expired_reserved > 0 then
    update public.openrouter_model_health_budget
    set reserved_usd = greatest(0, reserved_usd - v_expired_reserved),
        actual_cost_usd = actual_cost_usd + v_expired_reserved,
        updated_at = now()
    where id = 1;
    v_budget.reserved_usd := greatest(0, v_budget.reserved_usd - v_expired_reserved);
    v_budget.actual_cost_usd := v_budget.actual_cost_usd + v_expired_reserved;
  end if;

  if v_budget.actual_cost_usd + v_budget.reserved_usd + p_reserved_usd > v_budget.hard_limit_usd then
    return null;
  end if;

  insert into public.openrouter_model_health_test_runs (model_id, reserved_usd)
  values (left(p_model_id, 200), p_reserved_usd)
  returning id into v_run_id;

  update public.openrouter_model_health_budget
  set reserved_usd = reserved_usd + p_reserved_usd, updated_at = now()
  where id = 1;

  return v_run_id;
end;
$$;

create or replace function public.finish_openrouter_model_health_test(
  p_run_id uuid,
  p_status text,
  p_actual_cost_usd numeric,
  p_response_model text default null,
  p_error_code text default null,
  p_error_message text default null,
  p_latency_ms integer default null
) returns void
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_run public.openrouter_model_health_test_runs%rowtype;
  v_actual numeric(12, 8);
begin
  if p_status not in ('passed', 'failed', 'indeterminate')
     or p_actual_cost_usd is null or p_actual_cost_usd < 0 then
    raise exception 'Invalid model test result';
  end if;

  select * into v_run
  from public.openrouter_model_health_test_runs
  where id = p_run_id
  for update;

  if not found or v_run.status <> 'reserved' then
    raise exception 'Model test reservation not found or already completed';
  end if;

  v_actual := round(p_actual_cost_usd, 8);

  update public.openrouter_model_health_test_runs
  set status = p_status, actual_cost_usd = v_actual,
      error_code = left(p_error_code, 100),
      completed_at = now()
  where id = p_run_id;

  update public.openrouter_model_health_budget
  set reserved_usd = greatest(0, reserved_usd - v_run.reserved_usd),
      actual_cost_usd = actual_cost_usd + v_actual,
      updated_at = now()
  where id = 1;

  insert into public.openrouter_model_health_checks
    (model_id, status, tested_at, response_model, error_code, error_message, latency_ms, actual_cost_usd)
  values
    (v_run.model_id, p_status, now(), left(p_response_model, 200),
     left(p_error_code, 100), left(p_error_message, 500), p_latency_ms, v_actual)
  on conflict (model_id) do update set
    status = excluded.status, tested_at = excluded.tested_at,
    response_model = excluded.response_model, error_code = excluded.error_code,
    error_message = excluded.error_message, latency_ms = excluded.latency_ms,
    actual_cost_usd = excluded.actual_cost_usd;
end;
$$;

revoke all on function public.reserve_openrouter_model_health_test(text, numeric) from public, anon, authenticated;
revoke all on function public.finish_openrouter_model_health_test(uuid, text, numeric, text, text, text, integer) from public, anon, authenticated;
grant execute on function public.reserve_openrouter_model_health_test(text, numeric) to service_role;
grant execute on function public.finish_openrouter_model_health_test(uuid, text, numeric, text, text, text, integer) to service_role;
