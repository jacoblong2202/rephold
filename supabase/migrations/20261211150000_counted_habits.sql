-- Counted habits: water in millilitres, steps, glasses. A habit with a target is
-- done for a day once that day's amount reaches it; one without stays a plain tick.

alter table public.habits
  add column target integer check (target is null or target between 1 and 1000000),
  add column unit   text    check (unit is null or char_length(unit) between 1 and 12),
  add column step   integer check (step is null or step between 1 and 1000000);

alter table public.habit_logs
  add column amount integer check (amount is null or amount between 0 and 10000000);

-- Recompute whether a day is complete, and store it.
--   complete = (session finished OR rest day) AND protein >= target
--              AND every habit due that day done
-- A habit is due on a day when it is active, that weekday is one of its chosen days,
-- and the day is on or after the day it was added. It is done when it has a log for the
-- day and, if it counts towards a target, the logged amount reaches the target. A log
-- with no amount is a plain tick and always counts. Mirrors computeDay in lib/day.ts.
-- Runs as the caller, so RLS applies.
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
       select 1 from public.habit_logs l
        where l.habit_id = h.id and l."date" = p_date
          and (h.target is null or l.amount is null or l.amount >= h.target)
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
