alter table public.code_projects
  add column if not exists active_connectors jsonb not null default '[]'::jsonb,
  add column if not exists connector_documentation text not null default '',
  add column if not exists integration_config jsonb not null default '{}'::jsonb;
