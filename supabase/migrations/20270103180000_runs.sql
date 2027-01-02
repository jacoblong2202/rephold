-- Running. A run is stored once, when it is finished: while it is under way it lives on the
-- phone. It holds its totals, the time of each kilometre, and for a run measured by GPS the
-- line it followed. A run logged by hand has no line. Only the owner can read any of it.

-- The runs planned for the week, the way workouts are: a kind, a distance and its days.
create table public.run_plans (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind        text not null constraint run_plans_kind_check check (kind in ('easy', 'long', 'tempo', 'intervals')),
  distance_km numeric(5, 1) not null constraint run_plans_distance_check check (distance_km > 0 and distance_km <= 100),
  weekdays    integer[] not null default '{}' check (weekdays <@ array[0, 1, 2, 3, 4, 5, 6]),
  created_at  timestamptz not null default now()
);

create index run_plans_user_idx on public.run_plans (user_id);

alter table public.run_plans enable row level security;

create policy "run_plans: own rows" on public.run_plans for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.run_plans from anon;
grant select, insert, update, delete on public.run_plans to authenticated;

create table public.runs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date         date not null,
  started_at   timestamptz not null,
  completed_at timestamptz not null,
  name         text not null constraint runs_name_check check (char_length(name) between 1 and 60),
  -- What was aimed for, when something was.
  goal_km      numeric(5, 1) constraint runs_goal_km_check check (goal_km is null or (goal_km > 0 and goal_km <= 100)),
  goal_seconds integer constraint runs_goal_seconds_check check (goal_seconds is null or (goal_seconds > 0 and goal_seconds <= 86400)),
  distance_m   integer not null constraint runs_distance_check check (distance_m > 0 and distance_m <= 500000),
  -- Time moving. Time stood still is kept apart.
  duration_s   integer not null constraint runs_duration_check check (duration_s > 0 and duration_s <= 172800),
  paused_s     integer not null default 0 constraint runs_paused_check check (paused_s >= 0 and paused_s <= 172800),
  climb_m      integer constraint runs_climb_check check (climb_m is null or (climb_m >= 0 and climb_m <= 20000)),
  -- Seconds taken for each whole kilometre, in order.
  splits       jsonb not null default '[]'::jsonb
    constraint runs_splits_check check (jsonb_typeof(splits) = 'array' and jsonb_array_length(splits) <= 500),
  -- [[latitude, longitude], …], thinned to a few hundred points. Null for a run logged by hand.
  route        jsonb
    constraint runs_route_check check (route is null or (jsonb_typeof(route) = 'array' and pg_column_size(route) <= 120000)),
  source       text not null default 'gps' constraint runs_source_check check (source in ('gps', 'manual')),
  treadmill    boolean not null default false,
  -- 1 easy, 2 steady, 3 hard, 4 all out.
  effort       smallint constraint runs_effort_check check (effort is null or effort between 1 and 4),
  note         text constraint runs_note_check check (note is null or char_length(note) <= 280),
  plan_id      uuid references public.run_plans (id) on delete set null,
  created_at   timestamptz not null default now()
);

create index runs_user_date_idx on public.runs (user_id, date desc);
create index runs_plan_idx on public.runs (plan_id);

alter table public.runs enable row level security;

create policy "runs: own rows" on public.runs for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.runs from anon;
grant select, insert, update, delete on public.runs to authenticated;

-- How far the person means to run in a week. Null until they set one.
alter table public.profiles
  add column run_goal_km numeric(5, 1)
    constraint profiles_run_goal_check check (run_goal_km is null or (run_goal_km > 0 and run_goal_km <= 500));

-- A day now also counts when a run was finished or logged on it.
-- Mirrors computeDay in lib/day.ts. Runs as the caller, so RLS applies.
create or replace function public.recompute_day(p_date date)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid      uuid := (select auth.uid());
  v_complete boolean;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;

  select exists (
    select 1 from public.workout_sessions s
     where s.user_id = v_uid and s."date" = p_date and s.completed_at is not null
  ) or exists (
    select 1 from public.protein_logs l where l.user_id = v_uid and l."date" = p_date
  ) or exists (
    select 1 from public.runs r where r.user_id = v_uid and r."date" = p_date
  ) into v_complete;

  insert into public.day_status (user_id, "date", complete)
  values (v_uid, p_date, v_complete)
  on conflict (user_id, "date") do update set complete = excluded.complete;

  return v_complete;
end;
$$;
