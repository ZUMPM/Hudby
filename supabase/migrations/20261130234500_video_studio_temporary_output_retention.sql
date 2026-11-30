-- Enforce HUDBY's 24-hour retention for generated video outputs.
-- This is additive: no generation, billing, reservation, or history records are deleted.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Existing videos have no historical retention timestamp. Give them a one-time
-- 24-hour grace period from rollout so users are not surprised by immediate deletion.
update public.video_generations as g
set settings = coalesce(g.settings, '{}'::jsonb) || jsonb_build_object(
  'expires_at', (now() + interval '24 hours')::text,
  'output_retention_policy_version', 1
)
where g.mode <> 'analysis'
  and g.status in ('completed', 'completed_settlement_pending')
  and nullif(g.settings->>'expires_at', '') is null;

do $block$
begin
  if not exists (select 1 from vault.secrets where name = 'video_studio_cleanup_token') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'video_studio_cleanup_token',
      'Private token used only by the generated-video cleanup Edge Function'
    );
  end if;
end;
$block$;

create or replace function public.verify_video_studio_cleanup_token(p_token text)
returns boolean
language sql
security definer
set search_path = ''
as $function$
  select p_token is not null
    and p_token = (
      select decrypted_secret
        from vault.decrypted_secrets
       where name = 'video_studio_cleanup_token'
       limit 1
    );
$function$;

revoke all on function public.verify_video_studio_cleanup_token(text) from public, anon, authenticated;
grant execute on function public.verify_video_studio_cleanup_token(text) to service_role;

create or replace function public.list_expired_generated_video_records()
returns table(id uuid, user_id text, storage_path text, expires_at timestamptz)
language sql
security definer
set search_path = ''
as $function$
  select
    g.id,
    g.user_id,
    nullif(g.settings->>'output_storage_path', ''),
    coalesce(
      nullif(g.settings->>'expires_at', '')::timestamptz,
      nullif(g.settings->>'output_archived_at', '')::timestamptz + interval '24 hours',
      nullif(g.settings->>'output_available_at', '')::timestamptz + interval '24 hours',
      g.completed_at + interval '24 hours',
      g.created_at + interval '24 hours'
    )
  from public.video_generations as g
  where g.mode <> 'analysis'
    and g.status = 'completed'
    and (
      coalesce((g.settings->>'output_expired')::boolean, false) = false
      or nullif(g.settings->>'output_storage_path', '') is not null
    )
    and coalesce(
      nullif(g.settings->>'expires_at', '')::timestamptz,
      nullif(g.settings->>'output_archived_at', '')::timestamptz + interval '24 hours',
      nullif(g.settings->>'output_available_at', '')::timestamptz + interval '24 hours',
      g.completed_at + interval '24 hours',
      g.created_at + interval '24 hours'
    ) <= now()
  order by 4 asc
  limit 5000;
$function$;

revoke all on function public.list_expired_generated_video_records() from public, anon, authenticated;
grant execute on function public.list_expired_generated_video_records() to service_role;

do $block$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
    from cron.job
   where jobname = 'hudby-generated-video-cleanup'
   limit 1;

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'hudby-generated-video-cleanup',
    '*/15 * * * *',
    $job$
      select net.http_post(
        url := (
          select decrypted_secret from vault.decrypted_secrets
           where name = 'hudby_project_url' limit 1
        ) || '/functions/v1/cleanupVideoFiles',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', (
            select decrypted_secret from vault.decrypted_secrets
             where name = 'hudby_publishable_key' limit 1
          ),
          'x-cleanup-token', (
            select decrypted_secret from vault.decrypted_secrets
             where name = 'video_studio_cleanup_token' limit 1
          )
        ),
        body := jsonb_build_object('scheduled_at', now()),
        timeout_milliseconds := 60000
      );
    $job$
  );
end;
$block$;
