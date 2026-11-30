-- HUDBY Voice & Audio Studio: isolated metadata, private temporary media, and atomic billing wrapper.
-- This migration is additive. It does not alter Image Studio, Video Studio, chat, or existing cleanup scopes.

create extension if not exists pg_cron;
create extension if not exists pg_net;

create table if not exists public.audio_generations (
  id uuid primary key default gen_random_uuid(),
  user_id text not null,
  request_id text not null unique,
  tool text not null check (tool in (
    'text-to-speech','voice-generator','voiceover','narrator','audiobook',
    'podcast','conversation','voice-emotion','voice-cloning',
    'speech-to-text','transcription','translation','speaker-identification',
    'diarization','captioning','audio-summary','audio-understanding'
  )),
  model text not null,
  actual_model text,
  status text not null default 'submitting'
    check (status in (
      'submitting','processing','submission_unknown','completed',
      'completed_settlement_pending','completed_output_unavailable','failed','expired'
    )),
  settings jsonb not null default '{}'::jsonb,
  estimated_provider_cost_cents numeric not null default 0,
  reserved_cents numeric not null default 0,
  provider_cost_cents numeric,
  customer_charge_cents numeric,
  input_tokens numeric not null default 0,
  output_tokens numeric not null default 0,
  total_tokens numeric not null default 0,
  audio_seconds numeric,
  output_storage_path text,
  output_mime_type text,
  output_bytes bigint,
  expires_at timestamptz,
  openrouter_generation_id text,
  error_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  completed_at timestamptz
);

create index if not exists audio_generations_user_created_idx
  on public.audio_generations (user_id, created_at desc);
create index if not exists audio_generations_status_updated_idx
  on public.audio_generations (status, updated_at);
create index if not exists audio_generations_expiry_idx
  on public.audio_generations (expires_at)
  where output_storage_path is not null;

alter table public.audio_generations enable row level security;
revoke all on public.audio_generations from anon, authenticated;
grant select on public.audio_generations to authenticated;
grant all on public.audio_generations to service_role;

drop policy if exists "Users can read their own audio generations" on public.audio_generations;
create policy "Users can read their own audio generations"
  on public.audio_generations for select to authenticated
  using ((select auth.uid())::text = user_id);

drop policy if exists hudby_active_mfa_access on public.audio_generations;
create policy hudby_active_mfa_access
  on public.audio_generations as restrictive for all to authenticated
  using ((select private.hudby_user_can_access()))
  with check ((select private.hudby_user_can_access()));

-- Generated audio has a separate private bucket so long-form outputs are not constrained
-- by the existing 20 MB chat-attachments bucket limit.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'audio-studio',
  'audio-studio',
  false,
  104857600,
  array[
    'audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/ogg',
    'audio/flac','audio/opus','audio/mp4','audio/x-m4a','audio/aac','audio/webm',
    'audio/pcm','application/octet-stream'
  ]
)
on conflict (id) do update
set public = false,
    file_size_limit = 104857600,
    allowed_mime_types = excluded.allowed_mime_types;

-- Reuse the existing generic billing engine, but keep reservation state atomic for audio.
create or replace function public.settle_openrouter_audio_usage(
  p_user_id text,
  p_request_id text,
  p_reserved_cents numeric,
  p_customer_charge_cents numeric,
  p_provider_cost_cents numeric,
  p_model text,
  p_actual_model text,
  p_input_tokens numeric default 0,
  p_output_tokens numeric default 0,
  p_total_tokens numeric default 0,
  p_latency_ms numeric default null,
  p_generation_id text default null,
  p_provider_cost_estimated boolean default false,
  p_description text default null,
  p_cache_miss_tokens numeric default 0,
  p_cache_hit_tokens numeric default 0,
  p_completion_tokens numeric default 0
)
returns jsonb
language plpgsql
security invoker
set search_path = pg_catalog, public
as $function$
declare
  v_reservation_user_id text;
  v_reservation_cents numeric;
  v_reservation_status text;
  v_result jsonb;
begin
  if nullif(btrim(p_user_id), '') is null
     or nullif(btrim(p_request_id), '') is null then
    raise exception 'Audio settlement requires user_id and request_id';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_request_id, 0));

  select user_id, reserved_cents, status
    into v_reservation_user_id, v_reservation_cents, v_reservation_status
    from public.openrouter_credit_reservations
   where request_id = p_request_id
   for update;

  if not found
     or v_reservation_user_id is distinct from p_user_id
     or v_reservation_cents is distinct from p_reserved_cents then
    raise exception 'Audio credit reservation is missing or does not match';
  end if;

  if v_reservation_status not in ('reserved', 'settled') then
    raise exception 'Audio credit reservation is no longer available for settlement';
  end if;

  v_result := public.settle_openrouter_usage(
    p_user_id,
    p_request_id,
    p_reserved_cents,
    p_customer_charge_cents,
    p_provider_cost_cents,
    'voice_audio',
    p_model,
    p_actual_model,
    coalesce(p_input_tokens, 0),
    coalesce(p_output_tokens, 0),
    coalesce(p_total_tokens, 0),
    p_latency_ms,
    p_generation_id,
    coalesce(p_provider_cost_estimated, false),
    coalesce(p_description, 'Voice & Audio — ' || p_model),
    coalesce(p_cache_miss_tokens, 0),
    coalesce(p_cache_hit_tokens, 0),
    coalesce(p_completion_tokens, 0)
  );

  if v_reservation_status = 'reserved' then
    update public.openrouter_credit_reservations
       set status = 'settled', updated_at = now()
     where request_id = p_request_id
       and user_id = p_user_id
       and status = 'reserved';

    if not found then
      raise exception 'Audio reservation could not be marked settled';
    end if;
  end if;

  return v_result;
end;
$function$;

revoke all on function public.settle_openrouter_audio_usage(
  text,text,numeric,numeric,numeric,text,text,numeric,numeric,numeric,numeric,
  text,boolean,text,numeric,numeric,numeric
) from public, anon, authenticated;
grant execute on function public.settle_openrouter_audio_usage(
  text,text,numeric,numeric,numeric,text,text,numeric,numeric,numeric,numeric,
  text,boolean,text,numeric,numeric,numeric
) to service_role;

-- A separate cleanup secret/job keeps generated-audio deletion independent of image cleanup.
do $block$
begin
  if not exists (select 1 from vault.secrets where name = 'audio_studio_cleanup_token') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'audio_studio_cleanup_token',
      'Private token used only by the Voice & Audio temporary-media cleanup function'
    );
  end if;
end;
$block$;

create or replace function public.verify_audio_studio_cleanup_token(p_token text)
returns boolean
language sql
security definer
set search_path = ''
as $function$
  select p_token is not null
    and p_token = (
      select decrypted_secret
        from vault.decrypted_secrets
       where name = 'audio_studio_cleanup_token'
       limit 1
    );
$function$;

revoke all on function public.verify_audio_studio_cleanup_token(text) from public, anon, authenticated;
grant execute on function public.verify_audio_studio_cleanup_token(text) to service_role;

create or replace function public.list_expired_generated_audio_records()
returns table(id uuid, user_id text, storage_path text, status text)
language sql
security definer
set search_path = ''
as $function$
  select g.id, g.user_id, g.output_storage_path, g.status
    from public.audio_generations as g
   where g.expires_at <= now()
     and g.output_storage_path is not null
     and g.output_storage_path ~ (
       '^' || g.user_id || '/generated-audio/audio-studio/' || g.id::text ||
       '[.](mp3|wav|ogg|opus|flac|m4a|aac|webm|pcm)$'
     )
   order by g.expires_at asc
   limit 5000;
$function$;

revoke all on function public.list_expired_generated_audio_records() from public, anon, authenticated;
grant execute on function public.list_expired_generated_audio_records() to service_role;

do $block$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
    from cron.job
   where jobname = 'hudby-generated-audio-cleanup'
   limit 1;

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'hudby-generated-audio-cleanup',
    '*/15 * * * *',
    $job$
      select net.http_post(
        url := (
          select decrypted_secret from vault.decrypted_secrets
           where name = 'hudby_project_url' limit 1
        ) || '/functions/v1/cleanupAudioFiles',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', (
            select decrypted_secret from vault.decrypted_secrets
             where name = 'hudby_publishable_key' limit 1
          ),
          'x-cleanup-token', (
            select decrypted_secret from vault.decrypted_secrets
             where name = 'audio_studio_cleanup_token' limit 1
          )
        ),
        body := jsonb_build_object('scheduled_at', now()),
        timeout_milliseconds := 60000
      );
    $job$
  );
end;
$block$;

notify pgrst, 'reload schema';
