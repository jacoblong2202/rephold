-- Progress photos: a picture of yourself on a day, to look back on. The picture itself
-- lives in a private storage bucket, in a folder named after its owner; the row holds
-- where it is and a small thumbnail, so the Progress page can draw its strip without
-- asking storage for anything. Nobody but the owner can read either.

create table public.progress_photos (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date       date not null,
  -- The workout it was taken after, when there was one.
  session_id uuid references public.workout_sessions (id) on delete set null,
  -- "<user id>/<photo id>.jpg" in the progress-photos bucket.
  path       text not null constraint progress_photos_path_check check (char_length(path) <= 200),
  -- A ~300px JPEG as a data URL.
  thumb      text not null
    constraint progress_photos_thumb_check check (char_length(thumb) <= 60000 and thumb like 'data:image/%'),
  created_at timestamptz not null default now()
);

create index progress_photos_user_date_idx on public.progress_photos (user_id, date desc);
create index progress_photos_session_idx on public.progress_photos (session_id);

alter table public.progress_photos enable row level security;

create policy "progress_photos: own rows" on public.progress_photos for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and path like (select auth.uid())::text || '/%');

revoke all on public.progress_photos from anon;
grant select, insert, delete on public.progress_photos to authenticated;

-- The pictures. Private: they are only ever read through a short-lived signed link.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 3145728, array['image/jpeg']);

create policy "progress photos: read own" on storage.objects for select to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "progress photos: add own" on storage.objects for insert to authenticated
  with check (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);

create policy "progress photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'progress-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
