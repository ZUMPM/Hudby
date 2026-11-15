-- Atomic admin wallet adjustments. The RPC is callable only with the service role;
-- the Edge Function performs the admin-role check before invoking it.
create or replace function public.admin_adjust_wallet_credits(
  p_user_id text,
  p_amount_cents numeric,
  p_description text default null,
  p_adjusted_by text default null
) returns jsonb
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_wallet public.wallets%rowtype;
  v_previous numeric;
  v_new numeric;
  v_actual numeric;
begin
  if nullif(btrim(p_user_id), '') is null then
    raise exception 'user_id is required';
  end if;
  if p_amount_cents is null or p_amount_cents = 0 then
    raise exception 'amount_cents must be a non-zero number';
  end if;

  insert into public.wallets (user_id, balance, reserved, currency, total_credits, total_spent)
  values (p_user_id, 0, 0, 'USD', 0, 0)
  on conflict (user_id) where user_id is not null do nothing;

  select * into v_wallet
  from public.wallets
  where user_id = p_user_id
  for update;

  if not found then
    raise exception 'Wallet could not be created or found';
  end if;

  v_previous := coalesce(v_wallet.balance, 0);
  if p_amount_cents > 0 then
    v_new := v_previous + p_amount_cents;
    update public.wallets
      set balance = v_new,
          total_credits = coalesce(total_credits, 0) + p_amount_cents,
          updated_date = now()
      where id = v_wallet.id;
  else
    v_actual := -least(abs(p_amount_cents), greatest(v_previous, 0));
    v_new := greatest(0, v_previous + p_amount_cents);
    update public.wallets
      set balance = v_new,
          total_spent = coalesce(total_spent, 0) + abs(v_actual),
          updated_date = now()
      where id = v_wallet.id;
  end if;

  v_actual := v_new - v_previous;
  insert into public.transactions (
    user_id, amount, type, status, description, balance_after, metadata
  ) values (
    p_user_id,
    v_actual,
    'manual_adjustment',
    'completed',
    coalesce(nullif(p_description, ''), case when p_amount_cents > 0 then 'Admin credit adjustment' else 'Admin debit' end),
    v_new,
    jsonb_build_object('adjusted_by', p_adjusted_by, 'target_user', p_user_id)
  );

  return jsonb_build_object(
    'success', true,
    'user_id', p_user_id,
    'previous_balance', v_previous,
    'new_balance', v_new,
    'adjusted_amount', v_actual
  );
end;
$$;

revoke all on function public.admin_adjust_wallet_credits(text,numeric,text,text) from public, anon, authenticated;
grant execute on function public.admin_adjust_wallet_credits(text,numeric,text,text) to service_role;
