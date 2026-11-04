create table if not exists public.source_projects (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  category text not null default 'files_text' check (category in ('files_text')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.source_projects enable row level security;
grant select, insert, update, delete on public.source_projects to authenticated;

drop policy if exists "Users can read their source projects" on public.source_projects;
create policy "Users can read their source projects" on public.source_projects
  for select to authenticated using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their source projects" on public.source_projects;
create policy "Users can create their source projects" on public.source_projects
  for insert to authenticated with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their source projects" on public.source_projects;
create policy "Users can update their source projects" on public.source_projects
  for update to authenticated using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their source projects" on public.source_projects;
create policy "Users can delete their source projects" on public.source_projects
  for delete to authenticated using ((select auth.uid()) = user_id);

alter table public.user_sources
  add column if not exists project_id uuid references public.source_projects(id) on delete cascade;

insert into public.source_projects (user_id, title, category)
select distinct user_id, 'Imported sources', 'files_text'
from public.user_sources
where project_id is null
on conflict do nothing;

update public.user_sources s
set project_id = p.id
from public.source_projects p
where s.project_id is null
  and p.user_id = s.user_id
  and p.title = 'Imported sources'
  and p.category = 'files_text';

create index if not exists source_projects_user_created_idx
  on public.source_projects (user_id, created_at desc);
create index if not exists user_sources_project_created_idx
  on public.user_sources (project_id, created_at desc);

alter table public.conversations
  add column if not exists source_settings jsonb not null default '{}'::jsonb;

alter table public.code_projects
  add column if not exists source_settings jsonb not null default '{}'::jsonb;
