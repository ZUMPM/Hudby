-- Enforce passwordless email authentication, current account status, and opt-in TOTP MFA.
-- The Auth Hook is installed here but must be explicitly enabled in Supabase Auth > Hooks.

create or replace function public.hudby_reject_password_auth(event jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  auth_method text := event->>'authentication_method';
  claims jsonb := event->'claims';
  methods jsonb;
  has_email_first_factor boolean;
  has_totp boolean;
  has_email_change boolean;
  has_unsupported_method boolean;
begin
  if claims is null or jsonb_typeof(claims) <> 'object' then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'HUDBY supports email one-time-code sign-in only.'
      )
    );
  end if;

  if nullif(btrim(claims->>'email'), '') is null
    or coalesce(claims->>'phone', '') <> '' then
    return jsonb_build_object(
      'error', jsonb_build_object(
        'http_code', 403,
        'message', 'HUDBY supports email one-time-code sign-in only.'
      )
    );
  end if;

  if coalesce(claims->'app_metadata'->>'deleted', 'false') = 'true'
    or claims->'app_metadata'->>'role' = 'banned' then
    return jsonb_build_object(
      'error',
      jsonb_build_object(
        'http_code', 403,
        'message', 'This HUDBY account is disabled.'
      )
    );
  end if;

  methods := case
    when jsonb_typeof(claims->'amr') = 'array' then claims->'amr'
    else '[]'::jsonb
  end;

  select
    coalesce(bool_or(item->>'method' in ('otp', 'email/signup')), false),
    coalesce(bool_or(item->>'method' = 'totp'), false),
    coalesce(bool_or(item->>'method' = 'email_change'), false),
    coalesce(bool_or(item->>'method' not in ('otp', 'email/signup', 'totp', 'email_change')), false)
  into has_email_first_factor, has_totp, has_email_change, has_unsupported_method
  from jsonb_array_elements(methods) as amr(item);

  if has_unsupported_method then
    return jsonb_build_object(
      'error',
      jsonb_build_object(
        'http_code', 403,
        'message', 'This session used an unsupported sign-in method. Sign in again using your email one-time code.'
      )
    );
  end if;

  if auth_method in ('otp', 'email/signup') and has_email_first_factor then
    return jsonb_build_object('claims', claims);
  end if;

  if auth_method = 'totp' and has_email_first_factor and has_totp then
    return jsonb_build_object('claims', claims);
  end if;

  if auth_method = 'email_change' and (has_email_first_factor or has_email_change) then
    return jsonb_build_object('claims', claims);
  end if;

  if auth_method = 'token_refresh' and has_email_first_factor then
    return jsonb_build_object('claims', claims);
  end if;

  return jsonb_build_object(
    'error',
    jsonb_build_object(
      'http_code', 403,
      'message', 'HUDBY supports email one-time-code sign-in only.'
    )
  );
end;
$$;

grant usage on schema public to supabase_auth_admin;
revoke all on function public.hudby_reject_password_auth(jsonb) from public, anon, authenticated;
grant execute on function public.hudby_reject_password_auth(jsonb) to supabase_auth_admin;

create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.hudby_user_can_access()
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $hudby$ 
declare
  claims jsonb := auth.jwt();
  current_user_id uuid := auth.uid();
  methods jsonb;
begin
  methods := case
    when jsonb_typeof(claims->'amr') = 'array' then claims->'amr'
    else '[]'::jsonb
  end;

  -- Reject legacy password, magic-link, OAuth, phone, recovery and unknown sessions
  -- at the database boundary, including access tokens minted before the hook was enabled.
  if nullif(btrim(claims->>'email'), '') is null
    or coalesce(claims->>'phone', '') <> ''
    or not exists (
      select 1 from jsonb_array_elements(methods) as amr(item)
      where item->>'method' in ('otp', 'email/signup', 'email_change')
    )
    or exists (
      select 1 from jsonb_array_elements(methods) as amr(item)
      where item->>'method' not in ('otp', 'email/signup', 'totp', 'email_change')
    ) then
    return false;
  end if;

  return coalesce(
    (
      select
        coalesce(u.raw_app_meta_data->>'deleted', 'false') <> 'true'
        and coalesce(u.raw_app_meta_data->>'role', 'user') <> 'banned'
        and (
          coalesce(claims->>'aal', 'aal1') = 'aal2'
          or not exists (
            select 1
            from auth.mfa_factors as f
            where f.user_id = u.id
              and f.factor_type = 'totp'
              and f.status = 'verified'
          )
        )
      from auth.users as u
      where u.id = current_user_id
    ),
    false
  );
end;
$hudby$;

revoke all on function private.hudby_user_can_access() from public, anon;
grant execute on function private.hudby_user_can_access() to authenticated;

do $$
declare
  target record;
  policy_name text := 'hudby_active_mfa_access';
begin
  for target in
    select n.nspname, c.relname
    from pg_class as c
    join pg_namespace as n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind in ('r', 'p')
      and c.relrowsecurity
      and (
        has_table_privilege('authenticated', c.oid, 'SELECT')
        or has_table_privilege('authenticated', c.oid, 'INSERT')
        or has_table_privilege('authenticated', c.oid, 'UPDATE')
        or has_table_privilege('authenticated', c.oid, 'DELETE')
      )
  loop
    execute format('drop policy if exists %I on %I.%I', policy_name, target.nspname, target.relname);
    execute format(
      'create policy %I on %I.%I as restrictive for all to authenticated using ((select private.hudby_user_can_access())) with check ((select private.hudby_user_can_access()))',
      policy_name, target.nspname, target.relname
    );
  end loop;
end;
$$;

-- Keep existing per-user bucket/folder policies; this adds an independent account/MFA gate.
drop policy if exists hudby_active_mfa_access on storage.objects;
create policy hudby_active_mfa_access
on storage.objects
as restrictive
for all
to authenticated
using ((select private.hudby_user_can_access()))
with check ((select private.hudby_user_can_access()));
