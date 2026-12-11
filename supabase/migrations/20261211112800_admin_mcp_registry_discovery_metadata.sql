-- Persist favicon and MCP initialize/tool metadata for admin-managed catalog entries only.
alter table public.admin_mcp_servers
  add column if not exists favicon_url text not null default '',
  add column if not exists server_info jsonb not null default '{}'::jsonb,
  add column if not exists discovered_tools jsonb not null default '[]'::jsonb,
  add column if not exists inspected_at timestamptz;
