-- Limits on the two things a stranger could run up: the landing page's email list and the
-- cost of food estimates. Plus the indexes Supabase's advisor asks for on lookup columns.

-- ── waitlist ────────────────────────────────────────────────────────────────
-- Anyone can add an address, and the key that lets them is public, so a script could post
-- straight to the table and skip the form's own checks. The list now takes only the pages
-- that carry the form, and only so many addresses an hour in all. A flood can hold the
-- list shut for the hour; it can no longer fill it.
alter table public.waitlist
  add constraint waitlist_source_known check (source in ('welcome', 'waitlist'));

create function public.waitlist_throttle() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select count(*) from public.waitlist where created_at > now() - interval '1 hour') >= 300 then
    raise exception 'The list is busy. Try again later.' using errcode = '53400';
  end if;
  return new;
end;
$$;

revoke all on function public.waitlist_throttle() from public, anon, authenticated;

create trigger waitlist_throttle before insert on public.waitlist
  for each row execute function public.waitlist_throttle();

create index waitlist_time_idx on public.waitlist (created_at desc);

-- ── food estimates ──────────────────────────────────────────────────────────
-- Each person already has their own limits. This is the ceiling for everyone together, so
-- a crowd of throwaway accounts can't run the bill past a known amount in a day. It answers
-- yes or no and nothing else: nobody learns how many estimates others have asked for.
create function public.food_scans_open() returns boolean
language sql stable security definer set search_path = ''
as $$
  select count(*) < 2000 from public.food_scans where created_at > now() - interval '24 hours';
$$;

revoke all on function public.food_scans_open() from public, anon;
grant execute on function public.food_scans_open() to authenticated;

create index food_scans_time_idx on public.food_scans (created_at desc);

-- ── lookup columns ──────────────────────────────────────────────────────────
create index feedback_user_idx                 on public.feedback (user_id);
create index habit_logs_habit_idx              on public.habit_logs (habit_id, user_id);
create index set_logs_session_idx              on public.set_logs (session_id, user_id);
create index workout_exercises_workout_user_idx on public.workout_exercises (workout_id, user_id);
create index workout_sessions_workout_user_idx on public.workout_sessions (workout_id, user_id);
