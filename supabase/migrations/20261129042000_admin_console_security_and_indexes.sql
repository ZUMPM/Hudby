-- Restrict administrative audit records to the server-side admin API only.
-- The admin Edge Function uses the service role for append/read operations.
revoke all on table public.audit_logs from public, anon, authenticated, service_role;

-- Table-level REVOKE does not remove separately granted column privileges.
-- Clear column ACLs as well, then grant only the intended service-role table access.
do $audit_column_acl$
declare
  column_name text;
begin
  for column_name in
    select attname
    from pg_attribute
    where attrelid = 'public.audit_logs'::regclass
      and attnum > 0
      and not attisdropped
  loop
    execute format(
      'revoke select (%1$I), insert (%1$I), update (%1$I), references (%1$I) on table public.audit_logs from public, anon, authenticated, service_role',
      column_name
    );
  end loop;
end;
$audit_column_acl$;

grant select, insert on table public.audit_logs to service_role;

drop policy if exists audit_logs_create on public.audit_logs;
drop policy if exists audit_logs_delete on public.audit_logs;
drop policy if exists audit_logs_update on public.audit_logs;
drop policy if exists audit_logs_read on public.audit_logs;

-- Account directory and user-detail query indexes. All are additive and idempotent.
create extension if not exists pg_trgm with schema extensions;

create index if not exists core_users_created_date_admin_idx
  on core.users (created_date desc);
create index if not exists core_users_deleted_role_admin_idx
  on core.users (deleted, role);
create index if not exists core_users_email_trgm_admin_idx
  on core.users using gin (email extensions.gin_trgm_ops);
create index if not exists core_users_full_name_trgm_admin_idx
  on core.users using gin (full_name extensions.gin_trgm_ops);

create index if not exists audit_logs_category_created_admin_idx
  on public.audit_logs (category, created_date desc);
create index if not exists audit_logs_target_created_admin_idx
  on public.audit_logs (category, target_id, created_date desc);
create index if not exists payments_user_created_admin_idx
  on public.payments (user_id, created_date desc);
create index if not exists transactions_user_created_admin_idx
  on public.transactions (user_id, created_date desc);
create index if not exists usage_records_user_created_admin_idx
  on public.usage_records (user_id, created_date desc);
create index if not exists api_requests_user_created_admin_idx
  on public.api_requests (user_id, created_date desc);

create index if not exists core_users_role_admin_idx
  on core.users (role);
create index if not exists usage_records_created_date_admin_idx
  on public.usage_records (created_date desc);
create index if not exists api_requests_created_date_admin_idx
  on public.api_requests (created_date desc);

-- Keep manual credit adjustments and their audit event in one database transaction.
-- This function remains service-role-only; the Edge Function verifies admin + MFA first.
create or replace function public.admin_adjust_wallet_credits(
  p_user_id text,
  p_amount_cents numeric,
  p_description text default null,
  p_adjusted_by text default null
)
returns jsonb
language plpgsql
set search_path = public
as $function$
declare
  v_wallet public.wallets%rowtype;
  v_previous numeric;
  v_new numeric;
  v_actual numeric;
  v_transaction_id text;
begin
  if nullif(btrim(p_user_id), '') is null then
    raise exception 'user_id is required';
  end if;
  if p_amount_cents is null or p_amount_cents = 0 then
    raise exception 'amount_cents must be a non-zero number';
  end if;
  if nullif(btrim(p_adjusted_by), '') is null then
    raise exception 'p_adjusted_by is required';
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
  )
  returning id into v_transaction_id;

  insert into public.audit_logs (
    severity, category, action, description, target_type, target_id, actor_id, metadata
  ) values (
    'info',
    'admin',
    'account.credits_adjusted',
    'Administrator adjusted account credits by ' || v_actual::text || ' cents.',
    'user',
    p_user_id,
    p_adjusted_by,
    jsonb_build_object(
      'adjusted_amount_cents', v_actual,
      'previous_balance_cents', v_previous,
      'new_balance_cents', v_new,
      'transaction_id', v_transaction_id
    )
  );

  return jsonb_build_object(
    'success', true,
    'user_id', p_user_id,
    'previous_balance', v_previous,
    'new_balance', v_new,
    'adjusted_amount', v_actual,
    'transaction_id', v_transaction_id
  );
end;
$function$;

revoke all on function public.admin_adjust_wallet_credits(text, numeric, text, text)
  from public, anon, authenticated, service_role;
grant execute on function public.admin_adjust_wallet_credits(text, numeric, text, text)
  to service_role;
