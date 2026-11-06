alter table public.code_projects
  add column if not exists deploy_key_id text,
  add column if not exists deploy_key_public text;

notify pgrst, 'reload schema';
