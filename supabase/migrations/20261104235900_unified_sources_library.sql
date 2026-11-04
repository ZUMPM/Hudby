alter table public.user_sources
  add column if not exists source_url text,
  add column if not exists storage_path text;

alter table public.user_sources
  drop constraint if exists user_sources_source_type_check;

alter table public.user_sources
  add constraint user_sources_source_type_check
  check (source_type = any (array['text'::text, 'file'::text, 'link'::text, 'code'::text]));

create index if not exists user_sources_user_created_idx
  on public.user_sources (user_id, created_at desc);
