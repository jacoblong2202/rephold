-- A day now counts when a workout was finished or any food was logged that day. Habits no
-- longer take part: they were removed from the app on 2 January 2027. Their tables and rows
-- are left in place, so nothing a person logged is lost.
-- Mirrors computeDay in lib/day.ts. Runs as the caller, so RLS applies.
-- Days already stored keep what they were given: nothing is judged again here.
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
  ) into v_complete;

  insert into public.day_status (user_id, "date", complete)
  values (v_uid, p_date, v_complete)
  on conflict (user_id, "date") do update set complete = excluded.complete;

  return v_complete;
end;
$$;

-- Run once on 2 January 2027 at the owner's request: days logged under the old 80% rule that
-- did not count are counted under the new one. It only ever adds a counted day.
with active as (
  select user_id, "date" from public.workout_sessions where completed_at is not null
  union
  select user_id, "date" from public.protein_logs
)
insert into public.day_status (user_id, "date", complete)
select a.user_id, a."date", true
  from active a
  left join public.day_status d on d.user_id = a.user_id and d."date" = a."date"
 where d.complete is not true
on conflict (user_id, "date") do update set complete = true;
