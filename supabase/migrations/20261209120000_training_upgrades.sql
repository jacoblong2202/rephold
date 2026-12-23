-- Training upgrades: display units, per-exercise rest and bodyweight flags,
-- per-session exercise plans, manual workout order, and "bests before this session".

alter table public.profiles
  add column unit text not null default 'kg' check (unit in ('kg', 'lb'));

alter table public.workouts
  add column position integer not null default 0;

update public.workouts w
set position = r.rn
from (
  select id, row_number() over (partition by user_id order by created_at) - 1 as rn
  from public.workouts
) r
where r.id = w.id;

alter table public.workout_exercises
  add column rest_seconds integer not null default 90 check (rest_seconds between 0 and 900),
  add column bodyweight boolean not null default false;

-- The session's own exercise list, so an exercise added or swapped mid-session
-- doesn't change the workout it started from. Null means "use the workout as is".
alter table public.workout_sessions
  add column plan jsonb;

-- Best lifts per exercise across every session except the given one: what a set
-- in that session has to beat to count as a record.
create or replace function public.exercise_bests_before(p_session uuid)
returns table (
  exercise_name text,
  max_weight_kg numeric,
  best_est_1rm_kg numeric,
  max_reps integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select l.exercise_name,
         max(l.weight_kg),
         max(round(l.weight_kg * (1 + l.reps / 30.0), 1)),
         max(l.reps)
  from public.set_logs l
  where l.user_id = (select auth.uid())
    and l.session_id <> p_session
  group by l.exercise_name;
$$;

revoke all on function public.exercise_bests_before(uuid) from public, anon;
grant execute on function public.exercise_bests_before(uuid) to authenticated;
