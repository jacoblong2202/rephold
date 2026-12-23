-- Body weight: one weigh-in per day per user (logging again that day replaces it),
-- always stored in kilograms, plus an optional goal weight on the profile.

create table public.body_weights (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date       date not null,
  weight_kg  numeric(5, 2) not null check (weight_kg between 20 and 400),
  created_at timestamptz not null default now(),
  unique (user_id, date)
);

alter table public.body_weights enable row level security;

create policy "body_weights: own rows" on public.body_weights for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.body_weights from anon;
grant select, insert, update, delete on public.body_weights to authenticated;

alter table public.profiles
  add column goal_weight_kg numeric(5, 2)
  constraint profiles_goal_weight_kg_check check (goal_weight_kg between 20 and 400);
