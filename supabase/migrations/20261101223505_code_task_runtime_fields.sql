alter table public.code_tasks
  add column if not exists request_id text,
  add column if not exists active_connectors jsonb not null default '[]'::jsonb,
  add column if not exists approved_connectors jsonb not null default '[]'::jsonb,
  add column if not exists design_references text,
  add column if not exists connector_documentation text,
  add column if not exists generated_files jsonb not null default '[]'::jsonb;

create index if not exists code_tasks_request_lookup_idx
  on public.code_tasks (project_id, user_id, request_id)
  where request_id is not null and request_id <> '';