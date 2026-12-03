-- Canonical, account-scoped source files for HUDBY's unified code workspace.
-- Runtime sandboxes are disposable; these rows remain the durable source of truth.

create table public.code_project_files (
  id text primary key default substr(replace(gen_random_uuid()::text, '-', ''), 1, 24),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  created_by text default (auth.jwt() ->> 'email'),
  created_by_id text not null default (auth.uid())::text,
  project_id text not null references public.code_projects(id) on delete cascade,
  user_id text not null,
  path text not null,
  content text not null default '',
  revision integer not null default 1,
  constraint code_project_files_project_path_unique unique (project_id, path),
  constraint code_project_files_revision_positive check (revision > 0),
  constraint code_project_files_content_size check (octet_length(content) <= 2097152),
  constraint code_project_files_safe_path check (
    length(path) between 1 and 512
    and path !~ '^/'
    and path !~ '(^|/)\.\.(/|$)'
    and path !~ '(^|/)\.(/|$)'
    and path !~ '//'
    and path !~ '/$'
    and position(chr(92) in path) = 0
    and position(chr(10) in path) = 0
    and position(chr(13) in path) = 0
    and path !~ '[[:cntrl:]]'
    and path !~* '(^|/)\.git(/|$)'
    and path !~* '(^|/)(node_modules|dist|build|\.next|\.hudby|\.vercel|\.cache|\.turbo)(/|$)'
    and (path !~* '(^|/)\.env($|\.)' or path ~* '(^|/)\.env\.example$')
    and path !~* '(^|/)(\.npmrc|\.yarnrc(\.yml)?|\.pypirc|\.netrc|auth\.json|credentials\.json|\.dockerconfigjson)$'
    and path !~* '(^|/)(id_rsa|id_ed25519|[^/]+\.(pem|key))$'
  ),
  constraint code_project_files_owner_matches_creator check (user_id = created_by_id)
);


-- Move existing lightweight Code-mode files into the canonical table. The legacy
-- JSONB column is deliberately retained as a rollback/compatibility copy.
insert into public.code_project_files (project_id, user_id, created_by_id, path, content)
select
  project.id,
  project.created_by_id,
  project.created_by_id,
  file.item ->> 'path',
  file.item ->> 'content'
from public.code_projects as project
cross join lateral jsonb_array_elements(
  case
    when jsonb_typeof(project.code_files) = 'array' then project.code_files
    else '[]'::jsonb
  end
) as file(item)
where project.mode = 'code'
  and nullif(project.created_by_id, '') is not null
  and nullif(btrim(file.item ->> 'path'), '') is not null
  and length(file.item ->> 'path') <= 512
  and (file.item ->> 'path') !~ '^/'
  and (file.item ->> 'path') !~ '(^|/)\.\.(/|$)'
  and (file.item ->> 'path') !~ '(^|/)\.(/|$)'
  and (file.item ->> 'path') !~ '//'
  and (file.item ->> 'path') !~ '/$'
  and position(chr(92) in (file.item ->> 'path')) = 0
  and position(chr(10) in (file.item ->> 'path')) = 0
  and position(chr(13) in (file.item ->> 'path')) = 0
  and (file.item ->> 'path') !~ '[[:cntrl:]]'
  and (file.item ->> 'path') !~* '(^|/)\.git(/|$)'
  and (file.item ->> 'path') !~* '(^|/)(node_modules|dist|build|\.next|\.hudby|\.vercel|\.cache|\.turbo)(/|$)'
  and (
    (file.item ->> 'path') !~* '(^|/)\.env($|\.)'
    or (file.item ->> 'path') ~* '(^|/)\.env\.example$'
  )
  and (file.item ->> 'path') !~* '(^|/)(\.npmrc|\.yarnrc(\.yml)?|\.pypirc|\.netrc|auth\.json|credentials\.json|\.dockerconfigjson)$'
  and (file.item ->> 'path') !~* '(^|/)(id_rsa|id_ed25519|[^/]+\.(pem|key))$'
  and file.item ->> 'content' is not null
  and octet_length(file.item ->> 'content') <= 2097152
on conflict (project_id, path) do nothing;

create index code_project_files_user_project_idx
  on public.code_project_files (user_id, project_id);

alter table public.code_project_files enable row level security;

revoke all on table public.code_project_files from public, anon;
grant select, insert, update, delete on table public.code_project_files to authenticated;
grant all on table public.code_project_files to service_role;

create policy code_project_files_select
on public.code_project_files
for select
to authenticated
using (
  user_id = (select auth.uid())::text
  and created_by_id = (select auth.uid())::text
  and exists (
    select 1
    from public.code_projects as project
    where project.id = code_project_files.project_id
      and project.created_by_id = (select auth.uid())::text
  )
);

create policy code_project_files_insert
on public.code_project_files
for insert
to authenticated
with check (
  user_id = (select auth.uid())::text
  and created_by_id = (select auth.uid())::text
  and exists (
    select 1
    from public.code_projects as project
    where project.id = code_project_files.project_id
      and project.created_by_id = (select auth.uid())::text
  )
);

create policy code_project_files_update
on public.code_project_files
for update
to authenticated
using (
  user_id = (select auth.uid())::text
  and created_by_id = (select auth.uid())::text
  and exists (
    select 1
    from public.code_projects as project
    where project.id = code_project_files.project_id
      and project.created_by_id = (select auth.uid())::text
  )
)
with check (
  user_id = (select auth.uid())::text
  and created_by_id = (select auth.uid())::text
  and exists (
    select 1
    from public.code_projects as project
    where project.id = code_project_files.project_id
      and project.created_by_id = (select auth.uid())::text
  )
);

create policy code_project_files_delete
on public.code_project_files
for delete
to authenticated
using (
  user_id = (select auth.uid())::text
  and created_by_id = (select auth.uid())::text
  and exists (
    select 1
    from public.code_projects as project
    where project.id = code_project_files.project_id
      and project.created_by_id = (select auth.uid())::text
  )
);

-- This table is introduced after the global MFA migration, so add its independent
-- restrictive account/MFA gate explicitly rather than relying on the old migration loop.
create policy hudby_active_mfa_access
on public.code_project_files
as restrictive
for all
to authenticated
using ((select private.hudby_user_can_access()))
with check ((select private.hudby_user_can_access()));



-- Runtime metadata is user-readable but can only be changed through the
-- authenticated, MFA-aware RPCs below. Sandbox names are derived server-side.
create table public.code_project_runtime_sessions (
  project_id text primary key references public.code_projects(id) on delete cascade,
  user_id text not null,
  created_by_id text not null default (auth.uid())::text,
  sandbox_name text not null unique,
  status text not null default 'stopped',
  install_status text,
  preview_url text,
  last_error text,
  last_active_at timestamptz not null default now(),
  created_date timestamptz not null default now(),
  updated_date timestamptz not null default now(),
  constraint code_project_runtime_sessions_owner_matches_creator check (user_id = created_by_id),
  constraint code_project_runtime_sessions_sandbox_name_valid check (sandbox_name ~ '^hudby-[0-9a-f]{24}$'),
  constraint code_project_runtime_sessions_status_valid check (status in ('provisioning', 'installing', 'running', 'stopped', 'error')),
  constraint code_project_runtime_sessions_install_status_valid check (install_status is null or install_status in ('pending', 'installing', 'ready', 'failed')),
  constraint code_project_runtime_sessions_preview_url_size check (preview_url is null or length(preview_url) <= 2048),
  constraint code_project_runtime_sessions_error_size check (last_error is null or length(last_error) <= 1000)
);

create index code_project_runtime_sessions_user_activity_idx
  on public.code_project_runtime_sessions (user_id, status, last_active_at desc);

create unique index code_project_runtime_sessions_one_active_per_user_idx
  on public.code_project_runtime_sessions (user_id)
  where status in ('provisioning', 'installing', 'running');

alter table public.code_project_runtime_sessions enable row level security;
revoke all on public.code_project_runtime_sessions from public, anon, authenticated;
grant select on public.code_project_runtime_sessions to authenticated;
grant all on public.code_project_runtime_sessions to service_role;

create policy code_project_runtime_sessions_select_own
  on public.code_project_runtime_sessions
  for select to authenticated
  using (
    user_id = (select auth.uid())::text
    and exists (
      select 1 from public.code_projects as project
      where project.id = code_project_runtime_sessions.project_id
        and project.created_by_id = (select auth.uid())::text
    )
  );

create policy hudby_active_mfa_access
  on public.code_project_runtime_sessions
  as restrictive
  for all to authenticated
  using ((select private.hudby_user_can_access()))
  with check ((select private.hudby_user_can_access()));

create or replace function public.claim_code_project_runtime_session(
  p_project_id text,
  p_sandbox_name text
)
returns public.code_project_runtime_sessions
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_user_id text := (select auth.uid())::text;
  v_project_owner text;
  v_session public.code_project_runtime_sessions;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not (select private.hudby_user_can_access()) then
    raise exception 'Additional authentication is required' using errcode = '42501';
  end if;

  select project.created_by_id into v_project_owner
  from public.code_projects as project
  where project.id = p_project_id;

  if v_project_owner is distinct from v_user_id then
    raise exception 'Project access denied' using errcode = '42501';
  end if;
  if p_sandbox_name !~ '^hudby-[0-9a-f]{24}$' then
    raise exception 'Invalid runtime identity' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.code_project_runtime_sessions as session
    where session.user_id = v_user_id
      and session.project_id <> p_project_id
      and session.status in ('provisioning', 'installing', 'running')
      and session.last_active_at >= now() - interval '15 minutes'
  ) then
    raise exception 'Another workspace runtime is active for this account. Stop it before starting another.'
      using errcode = '53300';
  end if;

  update public.code_project_runtime_sessions
  set status = 'stopped', install_status = null, preview_url = null, updated_date = now()
  where user_id = v_user_id
    and project_id <> p_project_id
    and status in ('provisioning', 'installing', 'running')
    and last_active_at < now() - interval '15 minutes';

  insert into public.code_project_runtime_sessions as existing (
    project_id, user_id, created_by_id, sandbox_name, status,
    install_status, preview_url, last_error, last_active_at, updated_date
  )
  values (
    p_project_id, v_user_id, v_user_id, p_sandbox_name, 'provisioning',
    'pending', null, null, now(), now()
  )
  on conflict (project_id) do update
  set sandbox_name = excluded.sandbox_name,
      status = 'provisioning',
      install_status = 'pending',
      preview_url = null,
      last_error = null,
      last_active_at = now(),
      updated_date = now()
  where existing.user_id = v_user_id
  returning * into v_session;

  if not found then
    raise exception 'Runtime ownership check failed' using errcode = '42501';
  end if;
  return v_session;
end;
$$;

create or replace function public.update_code_project_runtime_session(
  p_project_id text,
  p_status text,
  p_install_status text,
  p_preview_url text,
  p_last_error text
)
returns public.code_project_runtime_sessions
language plpgsql
security definer
set search_path = pg_catalog, public, pg_temp
as $$
declare
  v_user_id text := (select auth.uid())::text;
  v_session public.code_project_runtime_sessions;
begin
  if v_user_id is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if not (select private.hudby_user_can_access()) then
    raise exception 'Additional authentication is required' using errcode = '42501';
  end if;
  if p_status not in ('provisioning', 'installing', 'running', 'stopped', 'error') then
    raise exception 'Invalid runtime status' using errcode = '23514';
  end if;
  if p_install_status is not null and p_install_status not in ('pending', 'installing', 'ready', 'failed') then
    raise exception 'Invalid install status' using errcode = '23514';
  end if;
  if p_last_error is not null and length(p_last_error) > 1000 then
    raise exception 'Runtime error is too long' using errcode = '22001';
  end if;

  update public.code_project_runtime_sessions as session
  set status = p_status,
      install_status = p_install_status,
      preview_url = p_preview_url,
      last_error = p_last_error,
      last_active_at = now(),
      updated_date = now()
  where session.project_id = p_project_id
    and session.user_id = v_user_id
    and session.created_by_id = v_user_id
    and exists (
      select 1 from public.code_projects as project
      where project.id = session.project_id
        and project.created_by_id = v_user_id
    )
  returning * into v_session;

  if not found then
    raise exception 'Runtime ownership check failed' using errcode = '42501';
  end if;
  return v_session;
end;
$$;

revoke all on function public.claim_code_project_runtime_session(text, text) from public, anon;
revoke all on function public.update_code_project_runtime_session(text, text, text, text, text) from public, anon;
grant execute on function public.claim_code_project_runtime_session(text, text) to authenticated;
grant execute on function public.update_code_project_runtime_session(text, text, text, text, text) to authenticated;
