-- Habits become a tracker: each one can be set for chosen weekdays, a supplement
-- can carry its dose, and a habit only counts from the day it was added.

alter table public.habits
  add column weekdays integer[] not null default '{0,1,2,3,4,5,6}'
    check (weekdays <@ array[0,1,2,3,4,5,6] and cardinality(weekdays) between 1 and 7),
  add column dose text check (dose is null or char_length(dose) between 1 and 24),
  add column start_date date not null default current_date;

-- Habits that already exist started the day they were created.
update public.habits set start_date = (created_at at time zone 'UTC')::date;

-- Recompute whether a day is complete, and store it.
--   complete = (session finished OR rest day) AND protein >= target
--              AND every habit due that day ticked
-- A habit is due on a day when it is active, that weekday is one of its chosen days,
-- and the day is on or after the day it was added. The last part matters now that an
-- earlier day this week can be corrected: it is never judged against a habit that
-- did not exist yet. Mirrors computeDay in lib/day.ts. Runs as the caller, so RLS applies.
create or replace function public.recompute_day(p_date date)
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
     and extract(dow from p_date)::integer = any (h.weekdays)
     and h.start_date <= p_date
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
