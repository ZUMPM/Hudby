-- Private, per-user storage for files attached directly to chat messages.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat-attachments', 'chat-attachments', false, 20971520, null)
on conflict (id) do update
set public = false, file_size_limit = 20971520, allowed_mime_types = null;

drop policy if exists "Users can read their chat attachments" on storage.objects;
drop policy if exists "Users can upload their chat attachments" on storage.objects;
drop policy if exists "Users can delete their chat attachments" on storage.objects;

create policy "Users can read their chat attachments"
on storage.objects for select to authenticated
using (
  bucket_id = 'chat-attachments'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users can upload their chat attachments"
on storage.objects for insert to authenticated
with check (
  bucket_id = 'chat-attachments'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);

create policy "Users can delete their chat attachments"
on storage.objects for delete to authenticated
using (
  bucket_id = 'chat-attachments'
  and (storage.foldername(name))[1] = (select auth.uid())::text
);
