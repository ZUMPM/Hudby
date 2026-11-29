-- Temporarily retain generated images for 24 hours, then remove their Storage objects.
-- Existing chat attachments, user uploads, sources and legacy Image Studio paths are untouched.

create extension if not exists pg_cron;
create extension if not exists pg_net;

do $block$
begin
  if not exists (select 1 from vault.secrets where name = 'hudby_project_url') then
    perform vault.create_secret(
      'https://vtbxidqshrkbeewpqeaq.supabase.co',
      'hudby_project_url',
      'HUDBY Supabase project URL for scheduled generated-image cleanup'
    );
  end if;

  if not exists (select 1 from vault.secrets where name = 'image_studio_cleanup_token') then
    perform vault.create_secret(
      encode(extensions.gen_random_bytes(32), 'hex'),
      'image_studio_cleanup_token',
      'Private token used only by the generated-image cleanup Edge Function'
    );
  end if;

  if not exists (select 1 from vault.secrets where name = 'hudby_publishable_key') then
    perform vault.create_secret(
      'sb_publishable_Avqh67VQEoNs73i8Mwct8g_LkhJD5cT',
      'hudby_publishable_key',
      'Public Supabase publishable key used by the scheduled cleanup invocation'
    );
  end if;
end;
$block$;

create or replace function public.verify_image_studio_cleanup_token(p_token text)
returns boolean
language sql
security definer
set search_path = ''
as $function$
  select p_token is not null
    and p_token = (
      select decrypted_secret
      from vault.decrypted_secrets
      where name = 'image_studio_cleanup_token'
      limit 1
    );
$function$;

revoke all on function public.verify_image_studio_cleanup_token(text) from public, anon, authenticated;
grant execute on function public.verify_image_studio_cleanup_token(text) to service_role;

create or replace function public.list_expired_generated_image_paths()
returns table(name text)
language sql
security definer
set search_path = ''
as $function$
  select objects.name::text
  from storage.objects as objects
  where objects.bucket_id = 'chat-attachments'
    and objects.created_at < now() - interval '24 hours'
    and objects.name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}/generated-images/(chat|image-studio)/[^/]+$'
  order by objects.created_at asc
  limit 5000;
$function$;

revoke all on function public.list_expired_generated_image_paths() from public, anon, authenticated;
grant execute on function public.list_expired_generated_image_paths() to service_role;

do $block$
declare
  existing_job_id bigint;
begin
  select jobid into existing_job_id
  from cron.job
  where jobname = 'hudby-generated-image-cleanup'
  limit 1;

  if existing_job_id is not null then
    perform cron.unschedule(existing_job_id);
  end if;

  perform cron.schedule(
    'hudby-generated-image-cleanup',
    '*/15 * * * *',
    $job$
      select net.http_post(
        url := (
          select decrypted_secret
          from vault.decrypted_secrets
          where name = 'hudby_project_url'
          limit 1
        ) || '/functions/v1/cleanupGeneratedImages',
        headers := jsonb_build_object(
          'Content-Type', 'application/json',
          'apikey', (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'hudby_publishable_key'
            limit 1
          ),
          'x-cleanup-token', (
            select decrypted_secret
            from vault.decrypted_secrets
            where name = 'image_studio_cleanup_token'
            limit 1
          )
        ),
        body := jsonb_build_object('scheduled_at', now()),
        timeout_milliseconds := 60000
      );
    $job$
  );
end;
$block$;
