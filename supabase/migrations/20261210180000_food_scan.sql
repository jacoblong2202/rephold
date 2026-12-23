-- Food scan: a logged meal carries calories, carbs and fat alongside its protein,
-- plus a small thumbnail of the photo. Plain quick-adds leave the new columns null.
-- A scanned food can hold no protein at all, so grams may now be 0.

alter table public.protein_logs
  drop constraint protein_logs_grams_check,
  add constraint protein_logs_grams_check check (grams between 0 and 500),
  add column calories integer constraint protein_logs_calories_check check (calories between 0 and 5000),
  add column carbs_g  integer constraint protein_logs_carbs_g_check  check (carbs_g between 0 and 1000),
  add column fat_g    integer constraint protein_logs_fat_g_check    check (fat_g between 0 and 500),
  -- A ~120px JPEG as a data URL. Small enough to live on the row; no storage bucket needed.
  add column thumb    text    constraint protein_logs_thumb_check    check (char_length(thumb) <= 24000);

-- One row per photo sent for analysis, so the server can cap scans per person per day.
-- Rows can be added and read but never edited or removed, so the count can't be reset.
create table public.food_scans (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index food_scans_user_time_idx on public.food_scans (user_id, created_at);

alter table public.food_scans enable row level security;

create policy "food_scans: read own" on public.food_scans for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "food_scans: add own" on public.food_scans for insert to authenticated
  with check ((select auth.uid()) = user_id);

revoke all on public.food_scans from anon;
revoke all on public.food_scans from authenticated;
grant select, insert on public.food_scans to authenticated;
