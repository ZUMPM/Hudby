-- Temporary OpenRouter-hosted Image Studio outputs and separately billed vision analysis.
-- Existing storage_paths remain intact for historical generations.

alter table public.image_generations
  add column if not exists output_images jsonb not null default '[]'::jsonb;

alter table public.image_generations
  drop constraint if exists image_generations_status_check;

alter table public.image_generations
  add constraint image_generations_status_check
  check (status in (
    'submitting',
    'submission_unknown',
    'completed',
    'completed_settlement_pending',
    'completed_output_unavailable',
    'failed'
  ));

create table if not exists public.image_analysis_requests (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  request_id text not null unique,
  model text not null,
  actual_model text,
  analysis_type text not null
    check (analysis_type in ('understanding','description','ocr','analyzer')),
  prompt text not null default '',
  result text,
  status text not null default 'submitting'
    check (status in ('submitting','submission_unknown','completed','completed_settlement_pending','failed')),
  reserved_cents numeric not null default 0,
  input_tokens numeric not null default 0,
  output_tokens numeric not null default 0,
  total_tokens numeric not null default 0,
  provider_cost_cents numeric,
  customer_charge_cents numeric,
  openrouter_generation_id text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists image_analysis_requests_user_created_idx
  on public.image_analysis_requests (user_id, created_at desc);
create index if not exists image_analysis_requests_status_idx
  on public.image_analysis_requests (status, updated_at);

alter table public.image_analysis_requests enable row level security;
revoke all on public.image_analysis_requests from anon, authenticated;
grant select on public.image_analysis_requests to authenticated;
grant all on public.image_analysis_requests to service_role;

drop policy if exists "Users can read their own image analyses" on public.image_analysis_requests;
create policy "Users can read their own image analyses"
  on public.image_analysis_requests for select to authenticated
  using ((select auth.uid())::text = user_id);

drop policy if exists hudby_active_mfa_access on public.image_analysis_requests;
create policy hudby_active_mfa_access
  on public.image_analysis_requests as restrictive for all to authenticated
  using ((select private.hudby_user_can_access()))
  with check ((select private.hudby_user_can_access()));

notify pgrst, 'reload schema';
