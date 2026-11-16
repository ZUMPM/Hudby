-- Additive video studio schema. This migration does not alter existing billing tables or functions.
create table if not exists public.video_generations (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  request_id text not null unique,
  openrouter_job_id text unique,
  openrouter_generation_id text,
  model text not null,
  prompt text not null,
  mode text not null default 'text',
  settings jsonb not null default '{}'::jsonb,
  status text not null default 'submitting'
    check (status in ('submitting','submission_unknown','pending','in_progress','completed','completed_settlement_pending','failed','cancelled','expired')),
  estimated_provider_cost_cents numeric not null default 0,
  reserved_cents numeric not null default 0,
  provider_cost_cents numeric,
  customer_charge_cents numeric,
  output_count integer not null default 0,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists video_generations_user_created_idx
  on public.video_generations (user_id, created_at desc);
create index if not exists video_generations_status_idx
  on public.video_generations (status, updated_at);

alter table public.video_generations enable row level security;
revoke all on public.video_generations from anon, authenticated;
grant select, delete on public.video_generations to authenticated;
create policy "Users can read their own video generations"
  on public.video_generations for select to authenticated
  using ((select auth.uid())::text = user_id);
create policy "Users can delete their own terminal video generations"
  on public.video_generations for delete to authenticated
  using (
    (select auth.uid())::text = user_id
    and status in ('completed','failed','cancelled','expired')
  );

create or replace function public.settle_openrouter_video_usage(
  p_user_id text,
  p_request_id text,
  p_reserved_cents numeric,
  p_customer_charge_cents numeric,
  p_provider_cost_cents numeric,
  p_model text,
  p_generation_id text default null,
  p_latency_ms numeric default null
) returns jsonb
language plpgsql
set search_path = public
as $$
declare
  v_wallet_id text;
  v_balance numeric;
  v_reserved numeric;
  v_total_spent numeric;
  v_new_balance numeric;
  v_usage_record_id text;
  v_existing_user_id text;
  v_existing_charge numeric;
  v_existing_provider_cost numeric;
  v_reservation_user_id text;
  v_reservation_amount numeric;
  v_reservation_status text;
begin
  if nullif(btrim(p_user_id),'') is null or nullif(btrim(p_request_id),'') is null then
    raise exception 'Video settlement requires user_id and request_id';
  end if;
  if p_reserved_cents is null or p_reserved_cents <= 0
     or p_customer_charge_cents is null or p_customer_charge_cents < 0
     or p_provider_cost_cents is null or p_provider_cost_cents < 0 then
    raise exception 'Video settlement amounts are invalid';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_id, 0));
  select id, coalesce(balance,0), coalesce(reserved,0), coalesce(total_spent,0)
    into v_wallet_id, v_balance, v_reserved, v_total_spent
    from public.wallets where user_id = p_user_id for update;
  if not found then raise exception 'Video wallet was not found'; end if;

  select id, user_id, coalesce(customer_charge_cents,0), coalesce(provider_cost_cents,0)
    into v_usage_record_id, v_existing_user_id, v_existing_charge, v_existing_provider_cost
    from public.usage_records where provider='openrouter' and request_id=p_request_id;
  if found then
    if v_existing_user_id is distinct from p_user_id then
      raise exception 'Video settlement request belongs to another user';
    end if;
    return jsonb_build_object(
      'usage_record_id',v_usage_record_id,'balance_cents',v_balance,
      'customer_charge_cents',v_existing_charge,'provider_cost_cents',v_existing_provider_cost,
      'already_settled',true
    );
  end if;

  select user_id, reserved_cents, status
    into v_reservation_user_id, v_reservation_amount, v_reservation_status
    from public.openrouter_credit_reservations where request_id=p_request_id for update;
  if not found or v_reservation_user_id is distinct from p_user_id
     or v_reservation_status <> 'reserved'
     or v_reservation_amount is distinct from p_reserved_cents then
    raise exception 'Video credit reservation is missing or does not match';
  end if;
  if v_reserved < p_reserved_cents then raise exception 'Video wallet reservation is inconsistent'; end if;
  if v_balance < greatest(0, p_customer_charge_cents - p_reserved_cents) then
    raise exception 'Actual video charge exceeds the reservation and available balance';
  end if;

  v_new_balance := v_balance + p_reserved_cents - p_customer_charge_cents;
  update public.wallets
    set balance=v_new_balance, reserved=v_reserved-p_reserved_cents,
        total_spent=v_total_spent+p_customer_charge_cents, updated_date=now()
    where id=v_wallet_id;

  insert into public.usage_records(
    user_id, source, model, provider, input_tokens, output_tokens, total_tokens,
    provider_cost_cents, customer_charge_cents, status, request_id, latency_ms
  ) values (
    p_user_id, 'video', p_model, 'openrouter', 0, 0, 0,
    p_provider_cost_cents, p_customer_charge_cents, 'success', p_request_id, p_latency_ms
  ) returning id into v_usage_record_id;

  insert into public.transactions(
    user_id, usage_record_id, reference, amount, metadata, provider,
    balance_after, description, type, status
  ) values (
    p_user_id, v_usage_record_id, p_request_id, -p_customer_charge_cents,
    jsonb_build_object('model',p_model,'openrouter_generation_id',p_generation_id,'source','video'),
    'openrouter', v_new_balance, 'Video generation — ' || p_model,
    'usage_deduction', 'completed'
  );

  update public.openrouter_credit_reservations
    set status='settled', updated_at=now()
    where request_id=p_request_id and status='reserved';
  if not found then raise exception 'Video reservation could not be marked settled'; end if;

  return jsonb_build_object(
    'usage_record_id',v_usage_record_id,'balance_cents',v_new_balance,
    'customer_charge_cents',p_customer_charge_cents,
    'provider_cost_cents',p_provider_cost_cents,'already_settled',false
  );
end;
$$;

revoke all on function public.settle_openrouter_video_usage(text,text,numeric,numeric,numeric,text,text,numeric) from public, anon, authenticated;
grant execute on function public.settle_openrouter_video_usage(text,text,numeric,numeric,numeric,text,text,numeric) to service_role;
