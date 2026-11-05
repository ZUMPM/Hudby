alter table public.user_sources
  add column if not exists tags jsonb not null default '[]'::jsonb;

alter table public.user_sources
  drop constraint if exists user_sources_tags_array_check;

alter table public.user_sources
  add constraint user_sources_tags_array_check
  check (jsonb_typeof(tags) = 'array');
