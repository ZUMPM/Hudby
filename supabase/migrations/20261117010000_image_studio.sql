-- Additive image studio schema. Existing chat image generation and video studio remain untouched.
create table if not exists public.image_generations (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  request_id text not null unique,
  model text not null,
  actual_model text,
  provider_slug text,
  prompt text not null,
  settings jsonb not null default '{}'::jsonb,
  storage_paths text[] not null default '{}'::text[],
  status text not null default 'submitting'
    check (status in ('submitting','submission_unknown','completed','completed_settlement_pending','failed')),
  estimated_provider_cost_cents numeric not null default 0,
  reserved_cents numeric not null default 0,
  provider_cost_cents numeric,
  customer_charge_cents numeric,
  output_count integer not null default 0,
  error_message text,
  openrouter_generation_id text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists image_generations_user_created_idx
  on public.image_generations (user_id, created_at desc);
create index if not exists image_generations_status_idx
  on public.image_generations (status, updated_at);

alter table public.image_generations enable row level security;
revoke all on public.image_generations from anon, authenticated;
grant all on public.image_generations to service_role;
grant select, delete on public.image_generations to authenticated;

create policy "Users can read their own image generations"
  on public.image_generations for select to authenticated
  using ((select auth.uid())::text = user_id);

create policy "Users can delete their own terminal image generations"
  on public.image_generations for delete to authenticated
  using (
    (select auth.uid())::text = user_id
    and status in ('completed','failed')
  );

-- Image-specific settlement mirrors the proven video settlement flow but records source=image.
-- It is service-role only and idempotent by request_id.
create or replace function public.settle_openrouter_image_usage(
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
    raise exception 'Image settlement requires user_id and request_id';
  end if;
  if p_reserved_cents is null or p_reserved_cents <= 0
     or p_customer_charge_cents is null or p_customer_charge_cents < 0
     or p_provider_cost_cents is null or p_provider_cost_cents < 0 then
    raise exception 'Image settlement amounts are invalid';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_id, 0));
  select id, coalesce(balance,0), coalesce(reserved,0), coalesce(total_spent,0)
    into v_wallet_id, v_balance, v_reserved, v_total_spent
    from public.wallets where user_id = p_user_id for update;
  if not found then raise exception 'Image wallet was not found'; end if;

  select id, user_id, coalesce(customer_charge_cents,0), coalesce(provider_cost_cents,0)
    into v_usage_record_id, v_existing_user_id, v_existing_charge, v_existing_provider_cost
    from public.usage_records where provider='openrouter' and request_id=p_request_id;
  if found then
    if v_existing_user_id is distinct from p_user_id then
      raise exception 'Image settlement request belongs to another user';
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
    raise exception 'Image credit reservation is missing or does not match';
  end if;
  if v_reserved < p_reserved_cents then raise exception 'Image wallet reservation is inconsistent'; end if;
  if v_balance < greatest(0, p_customer_charge_cents - p_reserved_cents) then
    raise exception 'Actual image charge exceeds the reservation and available balance';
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
    p_user_id, 'image', p_model, 'openrouter', 0, 0, 0,
    p_provider_cost_cents, p_customer_charge_cents, 'success', p_request_id, p_latency_ms
  ) returning id into v_usage_record_id;

  insert into public.transactions(
    user_id, usage_record_id, reference, amount, metadata, provider,
    balance_after, description, type, status
  ) values (
    p_user_id, v_usage_record_id, p_request_id, -p_customer_charge_cents,
    jsonb_build_object('model',p_model,'openrouter_generation_id',p_generation_id,'source','image'),
    'openrouter', v_new_balance, 'Image generation — ' || p_model,
    'usage_deduction', 'completed'
  );

  update public.openrouter_credit_reservations
    set status='settled', updated_at=now()
    where request_id=p_request_id and status='reserved';
  if not found then raise exception 'Image reservation could not be marked settled'; end if;

  return jsonb_build_object(
    'usage_record_id',v_usage_record_id,'balance_cents',v_new_balance,
    'customer_charge_cents',p_customer_charge_cents,
    'provider_cost_cents',p_provider_cost_cents,'already_settled',false
  );
end;
$$;

revoke all on function public.settle_openrouter_image_usage(text,text,numeric,numeric,numeric,text,text,numeric) from public, anon, authenticated;
grant execute on function public.settle_openrouter_image_usage(text,text,numeric,numeric,numeric,text,text,numeric) to service_role;

notify pgrst, 'reload schema';
