-- Allow authenticated users (and anon) to *see* public buckets so storage
-- listing works. This only exposes bucket metadata; object-level access is
-- still governed by the storyboards_*_own policies on storage.objects.
drop policy if exists "public_bucket_read" on storage.buckets;
create policy "public_bucket_read"
on storage.buckets
for select
to anon, authenticated
using (public = true);
