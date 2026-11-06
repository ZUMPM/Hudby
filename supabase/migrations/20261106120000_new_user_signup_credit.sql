-- Grant each newly-created Supabase Auth user a one-time $0.50 Hudby Credits starter balance.
-- A unique wallet per auth user and INSERT-only trigger logic prevent repeat grants.

create unique index if not exists wallets_user_id_unique
  on public.wallets (user_id)
  where user_id is not null;

create or replace function core.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public, core
as $function$
declare
  new_wallet_id text;
begin
  insert into core.users (id, email, full_name, "role", "deleted")
  values (
    new.id,
    new.email,
    new.raw_user_meta_data->>'full_name',
    new.raw_app_meta_data->>'role',
    coalesce((nullif(new.raw_user_meta_data->>'deleted', ''))::boolean, false)
  )
  on conflict (id) do update set
    email = excluded.email,
    full_name = case
      when new.raw_user_meta_data ? 'full_name' then excluded.full_name
      else users.full_name
    end,
    "role" = case
      when new.raw_app_meta_data ? 'role'
        or (tg_op = 'UPDATE' and old.raw_app_meta_data ? 'role')
      then excluded."role"
      else users."role"
    end,
    "deleted" = case
      when new.raw_user_meta_data ? 'deleted' then excluded."deleted"
      else users."deleted"
    end;

  -- Never issue a starter grant on UPDATE, login, or profile synchronization.
  if tg_op = 'INSERT' then
    insert into public.wallets (
      user_id, balance, reserved, currency, total_credits, total_spent
    )
    values (new.id::text, 0.50, 0, 'USD', 0.50, 0)
    on conflict (user_id) where user_id is not null do nothing
    returning id into new_wallet_id;

    -- The transaction is written only when this trigger created the wallet.
    if new_wallet_id is not null then
      insert into public.transactions (
        user_id, amount, type, status, description, balance_after, metadata
      )
      values (
        new.id::text,
        0.50,
        'signup_bonus',
        'completed',
        'One-time $0.50 new account starter credits',
        0.50,
        jsonb_build_object('grant', 'new_user_signup', 'amount_usd', 0.50)
      );
    end if;
  end if;

  return new;
end;
$function$;

notify pgrst, 'reload schema';
