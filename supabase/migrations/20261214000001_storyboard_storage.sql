-- VidTerm web app: provision the "storyboards" storage bucket and RLS policies.
-- Each authenticated user's storyboards live at storage path <user-uuid>/<file>.film,
-- so policies are scoped to the caller's own folder.

-- Create the bucket (public; idempotent).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('storyboards', 'storyboards', true, 104857600, null)
on conflict (id) do update set public = excluded.public;

-- Storage objects RLS is enabled by default in Supabase; no alter needed.

drop policy if exists "storyboards_select_own" on storage.objects;
create policy "storyboards_select_own"
on storage.objects for select
to authenticated
using (
  bucket_id = 'storyboards'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "storyboards_insert_own" on storage.objects;
create policy "storyboards_insert_own"
on storage.objects for insert
to authenticated
with check (
  bucket_id = 'storyboards'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "storyboards_update_own" on storage.objects;
create policy "storyboards_update_own"
on storage.objects for update
to authenticated
using (
  bucket_id = 'storyboards'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'storyboards'
  and (storage.foldername(name))[1] = auth.uid()::text
);

drop policy if exists "storyboards_delete_own" on storage.objects;
create policy "storyboards_delete_own"
on storage.objects for delete
to authenticated
using (
  bucket_id = 'storyboards'
  and (storage.foldername(name))[1] = auth.uid()::text
);
