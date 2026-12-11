-- Additive registry for administrator-managed MCP catalog entries.
-- Existing connector catalog, user connections, credentials and MCP functions are untouched.

create table if not exists public.admin_mcp_servers (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  description text not null default '' check (char_length(description) <= 500),
  category text not null default 'Other' check (char_length(category) between 1 and 60),
  server_url text not null check (server_url ~* '^https://'),
  docs_url text not null default '' check (char_length(docs_url) <= 2048),
  setup_instructions text not null default '' check (char_length(setup_instructions) <= 2000),
  is_active boolean not null default true,
  created_by uuid,
  updated_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists admin_mcp_servers_active_name_idx
  on public.admin_mcp_servers (is_active, name);

create unique index if not exists admin_mcp_servers_server_url_unique_idx
  on public.admin_mcp_servers (lower(server_url));

alter table public.admin_mcp_servers enable row level security;
revoke all on table public.admin_mcp_servers from public, anon, authenticated;
grant select, insert, update, delete on table public.admin_mcp_servers to service_role;
