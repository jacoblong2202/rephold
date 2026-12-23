-- Exercise library: the user's own exercises (the built-in list ships with the app),
-- and room for timed holds, whose target is stored in seconds in target_reps.

create table public.custom_exercises (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 80),
  muscle     text not null check (muscle in (
    'lats', 'upper_back', 'lower_back', 'traps', 'chest', 'abs', 'obliques',
    'front_delts', 'side_delts', 'rear_delts', 'biceps', 'triceps', 'forearms',
    'quads', 'hamstrings', 'glutes', 'calves', 'adductors'
  )),
  equipment  text not null check (equipment in (
    'barbell', 'dumbbell', 'kettlebell', 'machine', 'cable', 'band', 'rings', 'bar', 'bodyweight'
  )),
  bodyweight boolean not null default false,
  timed      boolean not null default false,
  created_at timestamptz not null default now()
);

-- One exercise per name per user, whatever the capitals.
create unique index custom_exercises_user_name_idx
  on public.custom_exercises (user_id, lower(name));

alter table public.custom_exercises enable row level security;

create policy "custom_exercises: own rows" on public.custom_exercises for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.custom_exercises from anon;
grant select, insert, update, delete on public.custom_exercises to authenticated;

-- A two-minute plank needs a target above 100.
alter table public.workout_exercises
  drop constraint workout_exercises_target_reps_check,
  add constraint workout_exercises_target_reps_check check (target_reps between 1 and 600);
