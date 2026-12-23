-- RepHold · initial schema, Row Level Security and helper functions
-- DRAFT FOR APPROVAL. Not applied to any database yet.
--
-- Conventions
--   * Weekdays: 0 = Sunday … 6 = Saturday (matches JS Date.getDay() and Postgres extract(dow)).
--   * Weeks run Monday to Sunday (date_trunc('week')), used for the streak freeze.
--   * Every table carries user_id and has RLS on. The publishable key is public,
--     so these policies are the only thing between one user's data and another's.
--   * Child tables use composite foreign keys (parent_id, user_id) so a row can
--     never point at another user's parent, even if a policy were loosened later.

-- ───────────────────────────────────────────────────────────── tables ──

create table public.profiles (
  id                  uuid primary key references auth.users (id) on delete cascade,
  display_name        text check (char_length(display_name) <= 60),
  protein_target_g    integer not null default 140 check (protein_target_g between 20 and 400),
  onboarding_complete boolean not null default false,
  created_at          timestamptz not null default now()
);

create table public.workouts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  weekdays   integer[] not null default '{}' check (weekdays <@ array[0,1,2,3,4,5,6]),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.workout_exercises (
  id          uuid primary key default gen_random_uuid(),
  workout_id  uuid not null,
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 80),
  target_sets integer not null default 3 check (target_sets between 1 and 20),
  target_reps integer not null default 10 check (target_reps between 1 and 100),
  position    integer not null default 0,
  foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade
);

create table public.workout_sessions (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id   uuid,                       -- null once the workout is deleted; history stays
  workout_name text not null,              -- snapshot, so history reads correctly after renames/deletes
  "date"       date not null,
  started_at   timestamptz not null default now(),
  completed_at timestamptz,
  unique (id, user_id),
  unique (user_id, workout_id, "date"),
  foreign key (workout_id, user_id) references public.workouts (id, user_id)
    on delete set null (workout_id)
);

create table public.set_logs (
  id            uuid primary key default gen_random_uuid(),
  session_id    uuid not null,
  user_id       uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_name text not null check (char_length(exercise_name) between 1 and 80),
  set_number    integer not null check (set_number between 1 and 50),
  reps          integer not null check (reps between 0 and 1000),
  weight_kg     numeric(6,2) not null default 0 check (weight_kg >= 0),
  created_at    timestamptz not null default now(),
  unique (session_id, exercise_name, set_number),
  foreign key (session_id, user_id) references public.workout_sessions (id, user_id) on delete cascade
);

create table public.protein_logs (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  "date"     date not null,
  grams      integer not null check (grams between 1 and 500),
  label      text check (char_length(label) <= 60),
  created_at timestamptz not null default now()
);

create table public.saved_meals (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 60),
  grams      integer not null check (grams between 1 and 500),
  created_at timestamptz not null default now()
);

create table public.habits (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 60),
  kind        text not null check (kind in ('supplement', 'habit')),
  time_of_day text not null default 'anytime'
              check (time_of_day in ('morning', 'afternoon', 'evening', 'anytime')),
  active      boolean not null default true,
  position    integer not null default 0,   -- for reordering
  created_at  timestamptz not null default now(),
  unique (id, user_id)
);

create table public.habit_logs (
  id         uuid primary key default gen_random_uuid(),
  habit_id   uuid not null,
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  "date"     date not null,
  created_at timestamptz not null default now(),
  unique (habit_id, "date"),
  foreign key (habit_id, user_id) references public.habits (id, user_id) on delete cascade
);

create table public.day_status (
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  "date"      date not null,
  ate_well    boolean,                      -- null = not answered yet
  complete    boolean not null default false,
  freeze_used boolean not null default false,
  primary key (user_id, "date")
);

-- One streak freeze per user per Monday–Sunday week, enforced by the database.
create unique index day_status_one_freeze_per_week
  on public.day_status (user_id, (date_trunc('week', "date"::timestamp)))
  where freeze_used;

-- ──────────────────────────────────────────────────────────── indexes ──

create index workouts_user_idx            on public.workouts (user_id);
create index workout_exercises_order_idx  on public.workout_exercises (workout_id, position);
create index workout_exercises_user_idx   on public.workout_exercises (user_id);
create index workout_sessions_day_idx     on public.workout_sessions (user_id, "date");
create index workout_sessions_workout_idx on public.workout_sessions (workout_id);
create index set_logs_exercise_idx        on public.set_logs (user_id, exercise_name, created_at desc);
create index protein_logs_day_idx         on public.protein_logs (user_id, "date");
create index saved_meals_user_idx         on public.saved_meals (user_id);
create index habits_order_idx             on public.habits (user_id, position);
create index habit_logs_day_idx           on public.habit_logs (user_id, "date");

-- ───────────────────────────────────────────────── row level security ──

alter table public.profiles          enable row level security;
alter table public.workouts          enable row level security;
alter table public.workout_exercises enable row level security;
alter table public.workout_sessions  enable row level security;
alter table public.set_logs          enable row level security;
alter table public.protein_logs      enable row level security;
alter table public.saved_meals       enable row level security;
alter table public.habits            enable row level security;
alter table public.habit_logs        enable row level security;
alter table public.day_status        enable row level security;

-- profiles: read, create and update your own row. No delete (it goes with the auth user).
create policy "profiles: read own"   on public.profiles for select to authenticated
  using ((select auth.uid()) = id);
create policy "profiles: insert own" on public.profiles for insert to authenticated
  with check ((select auth.uid()) = id);
create policy "profiles: update own" on public.profiles for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- everything else: full access to your own rows, nothing else.
create policy "workouts: own rows" on public.workouts for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "workout_exercises: own rows" on public.workout_exercises for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "workout_sessions: own rows" on public.workout_sessions for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "set_logs: own rows" on public.set_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "protein_logs: own rows" on public.protein_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "saved_meals: own rows" on public.saved_meals for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "habits: own rows" on public.habits for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "habit_logs: own rows" on public.habit_logs for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "day_status: own rows" on public.day_status for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Table privileges: signed-in users only. Signed-out (anon) gets nothing at all.
revoke all on all tables in schema public from anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on
  public.workouts, public.workout_exercises, public.workout_sessions, public.set_logs,
  public.protein_logs, public.saved_meals, public.habits, public.habit_logs, public.day_status
  to authenticated;

-- ────────────────────────────────────────────────────────── functions ──

-- Create a profile row whenever someone signs up.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(left(new.raw_user_meta_data ->> 'display_name', 60), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Recompute whether a day is complete, and store it.
--   complete = (session finished OR rest day) AND protein >= target AND every active habit ticked
-- Runs as the caller, so RLS applies. The app calls this after each change to today.
-- It is deliberately not a trigger: past days are never re-judged against today's habit list.
create function public.recompute_day(p_date date)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid       uuid := (select auth.uid());
  v_target    integer;
  v_protein   integer;
  v_scheduled boolean;
  v_trained   boolean;
  v_open      integer;
  v_complete  boolean;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;

  select p.protein_target_g into v_target
    from public.profiles p where p.id = v_uid;

  select coalesce(sum(l.grams), 0) into v_protein
    from public.protein_logs l where l.user_id = v_uid and l."date" = p_date;

  select exists (
    select 1 from public.workouts w
     where w.user_id = v_uid and extract(dow from p_date)::integer = any (w.weekdays)
  ) into v_scheduled;

  select exists (
    select 1 from public.workout_sessions s
     where s.user_id = v_uid and s."date" = p_date and s.completed_at is not null
  ) into v_trained;

  select count(*) into v_open
    from public.habits h
   where h.user_id = v_uid and h.active
     and not exists (
       select 1 from public.habit_logs l where l.habit_id = h.id and l."date" = p_date
     );

  v_complete := coalesce(
    (v_trained or not v_scheduled) and v_protein >= v_target and v_open = 0,
    false
  );

  insert into public.day_status (user_id, "date", complete)
  values (v_uid, p_date, v_complete)
  on conflict (user_id, "date") do update set complete = excluded.complete;

  return v_complete;
end;
$$;

-- Current streak: completed days in the unbroken run ending today (or yesterday,
-- if today is still in progress). A frozen day bridges the run without adding to the count.
create function public.get_streak(p_today date)
returns integer
language sql
stable
security invoker
set search_path = ''
as $$
  with held as (
    select d."date", d.complete,
           row_number() over (order by d."date" desc) as rn
      from public.day_status d
     where d.user_id = (select auth.uid())
       and (d.complete or d.freeze_used)
       and d."date" <= p_today
  ),
  anchor as (
    select case when exists (select 1 from held h where h."date" = p_today)
                then p_today else p_today - 1 end as d
  )
  select count(*) filter (where h.complete)::integer
    from held h, anchor a
   where h."date" = a.d - (h.rn - 1)::integer;
$$;

revoke execute on function public.recompute_day(date), public.get_streak(date) from public, anon;
grant  execute on function public.recompute_day(date), public.get_streak(date) to authenticated;

-- Personal records per exercise. security_invoker makes the view obey the caller's RLS.
create view public.exercise_records
with (security_invoker = true) as
select user_id,
       exercise_name,
       max(weight_kg)                                as max_weight_kg,
       round(max(weight_kg * (1 + reps / 30.0)), 1)  as best_est_1rm_kg,   -- Epley estimate
       max(reps)                                     as max_reps,
       count(*)::integer                             as total_sets,
       max(created_at)                               as last_logged_at
  from public.set_logs
 group by user_id, exercise_name;

revoke all on public.exercise_records from anon;
grant select on public.exercise_records to authenticated;
