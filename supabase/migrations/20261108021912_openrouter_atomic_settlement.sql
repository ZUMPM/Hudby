-- Atomic, idempotent OpenRouter usage settlement.
-- Callable only with the Supabase service_role credential.
-- Whop billing and DeepSeek's existing chargeUsage path are intentionally untouched.

create unique index if not exists usage_records_openrouter_request_id_unique
  on public.usage_records (provider, request_id)
  where provider = 'openrouter' and request_id is not null;

create unique index if not exists transactions_openrouter_usage_record_unique
  on public.transactions (usage_record_id)
  where provider = 'openrouter' and usage_record_id is not null;

create or replace function public.settle_openrouter_usage(
  p_user_id text,
  p_request_id text,
  p_reserved_cents numeric,
  p_customer_charge_cents numeric,
  p_provider_cost_cents numeric,
  p_source text,
  p_model text,
  p_actual_model text,
  p_input_tokens numeric,
  p_output_tokens numeric,
  p_total_tokens numeric,
  p_latency_ms numeric,
  p_generation_id text,
  p_provider_cost_estimated boolean,
  p_description text,
  p_cache_miss_tokens numeric,
  p_cache_hit_tokens numeric,
  p_completion_tokens numeric
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $function$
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
begin
  if nullif(btrim(p_user_id), '') is null
     or nullif(btrim(p_request_id), '') is null then
    raise exception 'OpenRouter settlement requires user_id and request_id';
  end if;
  if p_reserved_cents is null or p_reserved_cents <= 0
     or p_customer_charge_cents is null or p_customer_charge_cents < 0
     or p_provider_cost_cents is null or p_provider_cost_cents < 0 then
    raise exception 'OpenRouter settlement amounts are invalid';
  end if;

  select id, coalesce(balance, 0), coalesce(reserved, 0), coalesce(total_spent, 0)
    into v_wallet_id, v_balance, v_reserved, v_total_spent
    from public.wallets
   where user_id = p_user_id
   for update;
  if not found then
    raise exception 'OpenRouter wallet was not found';
  end if;

  select id, user_id, coalesce(customer_charge_cents, 0), coalesce(provider_cost_cents, 0)
    into v_usage_record_id, v_existing_user_id, v_existing_charge, v_existing_provider_cost
    from public.usage_records
   where provider = 'openrouter' and request_id = p_request_id;
  if found then
    if v_existing_user_id is distinct from p_user_id then
      raise exception 'OpenRouter settlement request ID is already assigned to another user';
    end if;
    return jsonb_build_object(
      'usage_record_id', v_usage_record_id,
      'balance_cents', v_balance,
      'customer_charge_cents', v_existing_charge,
      'provider_cost_cents', v_existing_provider_cost,
      'already_settled', true
    );
  end if;

  if v_reserved < p_reserved_cents then
    raise exception 'OpenRouter reservation is missing or has already been consumed';
  end if;
  if v_balance < greatest(0, p_customer_charge_cents - p_reserved_cents) then
    raise exception 'OpenRouter actual charge exceeds the reserved amount and available wallet balance';
  end if;

  v_new_balance := v_balance + p_reserved_cents - p_customer_charge_cents;
  update public.wallets
     set balance = v_new_balance,
         reserved = v_reserved - p_reserved_cents,
         total_spent = v_total_spent + p_customer_charge_cents,
         updated_date = now()
   where id = v_wallet_id;

  insert into public.usage_records (
    user_id, source, model, provider, input_tokens, output_tokens, total_tokens,
    provider_cost_cents, customer_charge_cents, status, request_id, latency_ms
  ) values (
    p_user_id, p_source, p_model, 'openrouter', p_input_tokens, p_output_tokens, p_total_tokens,
    p_provider_cost_cents, p_customer_charge_cents, 'success', p_request_id, p_latency_ms
  )
  returning id into v_usage_record_id;

  insert into public.transactions (
    user_id, usage_record_id, reference, amount, metadata, provider,
    balance_after, description, type, status
  ) values (
    p_user_id,
    v_usage_record_id,
    p_request_id,
    -p_customer_charge_cents,
    jsonb_build_object(
      'model', p_model,
      'actual_model', p_actual_model,
      'cache_miss_tokens', p_cache_miss_tokens,
      'cache_hit_tokens', p_cache_hit_tokens,
      'completion_tokens', p_completion_tokens,
      'provider_cost_estimated', coalesce(p_provider_cost_estimated, false),
      'openrouter_generation_id', p_generation_id,
      'settlement_request_id', p_request_id
    ),
    'openrouter',
    v_new_balance,
    p_description,
    'usage_deduction',
    'completed'
  );

  return jsonb_build_object(
    'usage_record_id', v_usage_record_id,
    'balance_cents', v_new_balance,
    'customer_charge_cents', p_customer_charge_cents,
    'provider_cost_cents', p_provider_cost_cents,
    'already_settled', false
  );
end;
$function$;

revoke all on function public.settle_openrouter_usage(
  text, text, numeric, numeric, numeric, text, text, text, numeric, numeric,
  numeric, numeric, text, boolean, text, numeric, numeric, numeric
) from public, anon, authenticated;

grant execute on function public.settle_openrouter_usage(
  text, text, numeric, numeric, numeric, text, text, text, numeric, numeric,
  numeric, numeric, text, boolean, text, numeric, numeric, numeric
) to service_role;

notify pgrst, 'reload schema';
