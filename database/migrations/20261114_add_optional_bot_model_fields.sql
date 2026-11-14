alter table public.bots
  add column if not exists model_id text not null default '',
  add column if not exists model_name text not null default '';
