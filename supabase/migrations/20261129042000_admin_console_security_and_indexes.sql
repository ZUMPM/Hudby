-- Restrict administrative audit records to the server-side admin API only.
-- The admin Edge Function uses the service role for append/read operations.
revoke all on table public.audit_logs from public, anon, authenticated, service_role;
grant select, insert on table public.audit_logs to service_role;

drop policy if exists audit_logs_create on public.audit_logs;
drop policy if exists audit_logs_delete on public.audit_logs;
drop policy if exists audit_logs_update on public.audit_logs;
drop policy if exists audit_logs_read on public.audit_logs;

-- Account directory and user-detail query indexes. All are additive and idempotent.
create extension if not exists pg_trgm with schema extensions;

create index if not exists core_users_created_date_admin_idx
  on core.users (created_date desc);
create index if not exists core_users_deleted_role_admin_idx
  on core.users (deleted, role);
create index if not exists core_users_email_trgm_admin_idx
  on core.users using gin (email extensions.gin_trgm_ops);
create index if not exists core_users_full_name_trgm_admin_idx
  on core.users using gin (full_name extensions.gin_trgm_ops);

create index if not exists audit_logs_category_created_admin_idx
  on public.audit_logs (category, created_date desc);
create index if not exists payments_user_created_admin_idx
  on public.payments (user_id, created_date desc);
create index if not exists transactions_user_created_admin_idx
  on public.transactions (user_id, created_date desc);
create index if not exists usage_records_user_created_admin_idx
  on public.usage_records (user_id, created_date desc);
create index if not exists api_requests_user_created_admin_idx
  on public.api_requests (user_id, created_date desc);

create index if not exists core_users_role_admin_idx
  on core.users (role);
create index if not exists usage_records_created_date_admin_idx
  on public.usage_records (created_date desc);
create index if not exists api_requests_created_date_admin_idx
  on public.api_requests (created_date desc);
