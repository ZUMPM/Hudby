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
  constraint code_project_files_content_size check (octet_length(content) <= 1048576),
  constraint code_project_files_safe_path check (
    length(path) between 1 and 512
    and path !~ '^/'
    and path !~ '(^|/)\.\.(/|$)'
    and position(chr(92) in path) = 0
    and path !~ '(^|/)\.git(/|$)'
    and path !~ '(^|/)(node_modules|dist|build|\.next)(/|$)'
    and (path !~ '(^|/)\.env($|\.)' or path ~ '(^|/)\.env\.example$')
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
  and position(chr(92) in (file.item ->> 'path')) = 0
  and (file.item ->> 'path') !~ '(^|/)\.git(/|$)'
  and (file.item ->> 'path') !~ '(^|/)(node_modules|dist|build|\.next)(/|$)'
  and (
    (file.item ->> 'path') !~ '(^|/)\.env($|\.)'
    or (file.item ->> 'path') ~ '(^|/)\.env\.example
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

  )
  and (file.item ->> 'path') !~* '(^|/)(id_rsa|id_ed25519|[^/]+\.(pem|key))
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

  and file.item ->> 'content' is not null
  and octet_length(file.item ->> 'content') <= 1048576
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
