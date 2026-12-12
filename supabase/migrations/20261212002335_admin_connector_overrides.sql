-- Persistent administrator overrides for platform-managed connectors.
-- Soft deletion hides a connector globally without touching user connection or credential rows.
create table if not exists public.admin_connector_overrides (
  provider_id text primary key check (provider_id ~ '^[a-z0-9][a-z0-9-]{0,99}$' and lower(provider_id) <> 'github'),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  description text not null default '' check (char_length(description) <= 500),
  category text not null default 'Other' check (char_length(btrim(category)) between 1 and 60),
  server_url text not null default '' check (server_url = '' or server_url ~* '^https://'),
  docs_url text not null default '' check (char_length(docs_url) <= 2048 and (docs_url = '' or docs_url ~* '^https://')),
  setup_instructions text not null default '' check (char_length(setup_instructions) <= 2000),
  is_deleted boolean not null default false,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.admin_connector_overrides enable row level security;
revoke all on table public.admin_connector_overrides from public, anon, authenticated;
grant select, insert, update, delete on table public.admin_connector_overrides to service_role;
create index if not exists admin_connector_overrides_deleted_idx
  on public.admin_connector_overrides (is_deleted, provider_id);
