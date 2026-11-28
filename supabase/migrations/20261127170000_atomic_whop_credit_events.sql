-- Make Whop credit grants/refunds idempotent at the database boundary.
-- The unique key and wallet mutation share one transaction inside the RPC.
create unique index if not exists transactions_whop_reference_unique
  on public.transactions (provider, reference)
  where provider = 'whop' and reference is not null;

create or replace function public.process_whop_credit_event(
  p_user_id text,
  p_event_type text,
  p_event_reference text,
  p_amount_cents numeric,
  p_description text,
  p_checkout_configuration_id text default null,
  p_payment_id text default null
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $function$
declare
  v_wallet_id text;
  v_previous_balance numeric;
  v_new_balance numeric;
  v_delta numeric;
  v_transaction_id text;
  v_existing_user_id text;
  v_existing_amount numeric;
  v_existing_type text;
  v_existing_balance numeric;
  v_payment_lookup_id text;
  v_payment_row_id text;
begin
  if nullif(btrim(p_user_id), '') is null then
    raise exception 'Whop credit event requires a user ID';
  end if;
  if nullif(btrim(p_event_reference), '') is null then
    raise exception 'Whop credit event requires an event reference';
  end if;
  if p_event_type is null or p_event_type not in ('payment.succeeded', 'refund.created') then
    raise exception 'Unsupported Whop credit event type';
  end if;
  if p_amount_cents is null
     or p_amount_cents <= 0
     or p_amount_cents <> trunc(p_amount_cents) then
    raise exception 'Whop credit event amount must be a positive whole number';
  end if;

  v_delta := case
    when p_event_type = 'payment.succeeded' then p_amount_cents
    else -p_amount_cents
  end;

  -- Create a wallet safely if this is the user's first credit event, then
  -- serialize all credit events for this wallet before checking idempotency.
  insert into public.wallets (
    user_id, balance, reserved, currency, total_credits, total_spent
  )
  values (p_user_id, 0, 0, 'USD', 0, 0)
  on conflict (user_id) where user_id is not null do nothing;

  select id, coalesce(balance, 0)
    into v_wallet_id, v_previous_balance
    from public.wallets
   where user_id = p_user_id
   for update;

  if not found then
    raise exception 'Whop wallet could not be created or found';
  end if;

  v_new_balance := v_previous_balance + v_delta;

  -- A unique provider/reference constraint makes concurrent deliveries safe,
  -- including the unusual case where the same event is processed for two
  -- different wallet IDs at the same time.
  insert into public.transactions (
    user_id, reference, amount, provider, balance_after,
    description, type, status
  )
  values (
    p_user_id,
    p_event_reference,
    v_delta,
    'whop',
    v_new_balance,
    p_description,
    case when p_event_type = 'payment.succeeded' then 'top_up' else 'refund' end,
    'completed'
  )
  on conflict (provider, reference)
    where provider = 'whop' and reference is not null
    do nothing
  returning id into v_transaction_id;

  if v_transaction_id is null then
    select user_id, amount, type, balance_after
      into v_existing_user_id, v_existing_amount, v_existing_type, v_existing_balance
      from public.transactions
     where provider = 'whop' and reference = p_event_reference;

    if not found
       or v_existing_user_id is distinct from p_user_id
       or v_existing_amount is distinct from v_delta
       or v_existing_type is distinct from (
         case
           when p_event_type = 'payment.succeeded' then 'top_up'
           else 'refund'
         end
       ) then
      raise exception 'Whop event reference was already used with different payment details';
    end if;

    return jsonb_build_object(
      'success', true,
      'already_processed', true,
      'new_balance', v_existing_balance
    );
  end if;

  update public.wallets
     set balance = v_new_balance,
         total_credits = case
           when p_event_type = 'payment.succeeded'
             then coalesce(total_credits, 0) + p_amount_cents
           else coalesce(total_credits, 0)
         end,
         updated_date = now()
   where id = v_wallet_id;

  if p_event_type = 'payment.succeeded' then
    -- Preserve the existing checkout-configuration lookup and pending-payment
    -- fallback, but perform it in the same transaction as the wallet grant.
    v_payment_lookup_id := coalesce(
      nullif(p_checkout_configuration_id, ''),
      nullif(p_payment_id, '')
    );

    if v_payment_lookup_id is not null then
      select id into v_payment_row_id
        from public.payments
       where provider = 'whop'
         and provider_order_id = v_payment_lookup_id
       order by created_date desc
       limit 1
       for update;
    end if;

    if v_payment_row_id is null then
      select id into v_payment_row_id
        from public.payments
       where provider = 'whop'
         and user_id = p_user_id
         and amount_cents = p_amount_cents
         and status = 'pending'
       order by created_date desc
       limit 1
       for update;
    end if;

    if v_payment_row_id is not null then
      update public.payments
         set status = 'succeeded',
             provider_transaction_id = coalesce(nullif(p_payment_id, ''), p_event_reference),
             transaction_id = coalesce(nullif(p_payment_id, ''), p_event_reference),
             updated_date = now()
       where id = v_payment_row_id;
    end if;
  end if;

  return jsonb_build_object(
    'success', true,
    'already_processed', false,
    'transaction_id', v_transaction_id,
    'new_balance', v_new_balance
  );
end;
$function$;

revoke all on function public.process_whop_credit_event(text,text,text,numeric,text,text,text)
  from public, anon, authenticated;
grant execute on function public.process_whop_credit_event(text,text,text,numeric,text,text,text)
  to service_role;
