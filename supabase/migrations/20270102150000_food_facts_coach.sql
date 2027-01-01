-- ── more about a food ───────────────────────────────────────────────────────
-- What an estimate knows beyond calories and the three macros: the food's weight, its
-- fibre, sugar and salt, and how many servings were logged. All as logged, and all optional:
-- a meal typed in by hand has none of it.
alter table public.protein_logs add column facts jsonb;
alter table public.saved_meals  add column facts jsonb;

-- ── coach ───────────────────────────────────────────────────────────────────
-- One row per question put to the coach, so the server can cap what one person can ask.
-- Like food_scans: rows can be added and read but never edited or removed.
create table public.coach_asks (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index coach_asks_user_time_idx on public.coach_asks (user_id, created_at);
create index coach_asks_time_idx on public.coach_asks (created_at desc);

alter table public.coach_asks enable row level security;

create policy "coach_asks: read own" on public.coach_asks for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "coach_asks: add own" on public.coach_asks for insert to authenticated
  with check ((select auth.uid()) = user_id);

revoke all on public.coach_asks from anon;
revoke all on public.coach_asks from authenticated;
grant select, insert on public.coach_asks to authenticated;

-- The ceiling for everyone together. Answers yes or no and nothing else.
create function public.coach_open() returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) < 3000 from public.coach_asks where created_at > now() - interval '24 hours';
$$;

revoke all on function public.coach_open() from public, anon;
grant execute on function public.coach_open() to authenticated;
