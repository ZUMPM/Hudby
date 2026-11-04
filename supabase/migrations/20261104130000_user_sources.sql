create table if not exists public.user_sources (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null,
  content text not null default '',
  source_type text not null default 'text' check (source_type in ('text', 'file')),
  mime_type text,
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.user_sources enable row level security;
create index if not exists user_sources_user_created_idx on public.user_sources (user_id, created_at desc);
grant select, insert, update, delete on public.user_sources to authenticated;

drop policy if exists "Users can read their own sources" on public.user_sources;
create policy "Users can read their own sources"
  on public.user_sources for select to authenticated
  using ((select auth.uid()) = user_id);

drop policy if exists "Users can create their own sources" on public.user_sources;
create policy "Users can create their own sources"
  on public.user_sources for insert to authenticated
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can update their own sources" on public.user_sources;
create policy "Users can update their own sources"
  on public.user_sources for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users can delete their own sources" on public.user_sources;
create policy "Users can delete their own sources"
  on public.user_sources for delete to authenticated
  using ((select auth.uid()) = user_id);
