-- Fairer days, movable workouts, a remembered goal date, and two freezes a week.

-- ── profile ───────────────────────────────────────────────────────────────
-- goal_date: the date onboarding worked out for the goal weight.
-- first_day: the day onboarding was finished. That day counts with one thing logged.
alter table public.profiles
  add column goal_date date,
  add column first_day date;

-- ── moved and skipped workouts ────────────────────────────────────────────
-- One planned workout on one day, moved to another day or (to_date null) skipped.
-- The weekly plan itself never changes.
create table public.workout_moves (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  workout_id uuid not null,
  from_date  date not null,
  to_date    date check (to_date is null or to_date <> from_date),
  created_at timestamptz not null default now(),
  unique (user_id, workout_id, from_date),
  foreign key (workout_id, user_id) references public.workouts (id, user_id) on delete cascade
);

create index workout_moves_to_idx      on public.workout_moves (user_id, to_date);
create index workout_moves_workout_idx on public.workout_moves (workout_id, user_id);

alter table public.workout_moves enable row level security;

create policy "workout_moves: own rows" on public.workout_moves for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

revoke all on public.workout_moves from anon, authenticated;
grant select, insert, update, delete on public.workout_moves to authenticated;

-- ── two freezes a week ────────────────────────────────────────────────────
-- Was one, held by a unique index. An index can't count to two, so a trigger does.
drop index public.day_status_one_freeze_per_week;

create function public.limit_weekly_freezes()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_used integer;
begin
  if not new.freeze_used then
    return new;
  end if;
  -- One at a time per person, so two requests can't both see a free slot.
  perform pg_advisory_xact_lock(hashtextextended(new.user_id::text, 0));
  select count(*) into v_used
    from public.day_status d
   where d.user_id = new.user_id
     and d.freeze_used
     and d."date" <> new."date"
     and date_trunc('week', d."date"::timestamp) = date_trunc('week', new."date"::timestamp);
  if v_used >= 2 then
    raise exception 'both freezes for this week are used' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

revoke all on function public.limit_weekly_freezes() from public, anon, authenticated;

create trigger day_status_limit_freezes
  before insert or update of freeze_used, "date" on public.day_status
  for each row execute function public.limit_weekly_freezes();

-- ── whether a day counts ──────────────────────────────────────────────────
-- Training, food and habits each carry the same weight, and a day counts once the
-- average of them reaches 80%:
--   training  1 when a session is finished, else 0. Left out when none is planned.
--   food      protein eaten as a share of the target, up to 1.
--   habits    the share of the habits due that are done. A counted habit part of the
--             way to its target adds that part. Left out when none are due.
-- The day onboarding was finished counts with one thing logged. A planned workout that
-- was moved or skipped isn't planned for that day; one moved onto a day is.
-- Mirrors computeDay in lib/day.ts. Runs as the caller, so RLS applies.
create or replace function public.recompute_day(p_date date)
returns boolean
language plpgsql
security invoker
set search_path = ''
as $$
declare
  v_uid       uuid := (select auth.uid());
  v_target    integer;
  v_first_day date;
  v_protein   double precision;
  v_meals     integer;
  v_scheduled boolean;
  v_trained   boolean;
  v_due       integer;
  v_habits    double precision;
  v_done      double precision;
  v_parts     integer;
  v_complete  boolean;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;

  select p.protein_target_g, p.first_day into v_target, v_first_day
    from public.profiles p where p.id = v_uid;

  select coalesce(sum(l.grams), 0), count(*) into v_protein, v_meals
    from public.protein_logs l where l.user_id = v_uid and l."date" = p_date;

  select exists (
    select 1 from public.workouts w
     where w.user_id = v_uid and extract(dow from p_date)::integer = any (w.weekdays)
       and not exists (
         select 1 from public.workout_moves m
          where m.user_id = v_uid and m.workout_id = w.id and m.from_date = p_date
       )
  ) or exists (
    select 1 from public.workout_moves m where m.user_id = v_uid and m.to_date = p_date
  ) into v_scheduled;

  select exists (
    select 1 from public.workout_sessions s
     where s.user_id = v_uid and s."date" = p_date and s.completed_at is not null
  ) into v_trained;

  select count(*),
         coalesce(sum(
           case
             when l.habit_id is null then 0
             when h.target is null or l.amount is null then 1
             else least(l.amount::double precision / h.target, 1)
           end
         ), 0)
    into v_due, v_habits
    from public.habits h
    left join public.habit_logs l
      on l.habit_id = h.id and l.user_id = v_uid and l."date" = p_date
   where h.user_id = v_uid and h.active
     and extract(dow from p_date)::integer = any (h.weekdays)
     and h.start_date <= p_date;

  if p_date = v_first_day and (v_trained or v_meals > 0 or v_habits > 0) then
    v_complete := true;
  else
    v_done  := least(v_protein / greatest(coalesce(v_target, 1), 1), 1);
    v_parts := 1;
    if v_scheduled then
      v_parts := v_parts + 1;
      v_done  := v_done + case when v_trained then 1 else 0 end;
    end if;
    if v_due > 0 then
      v_parts := v_parts + 1;
      v_done  := v_done + v_habits / v_due;
    end if;
    v_complete := v_done / v_parts >= 0.8 - 1e-9;
  end if;

  insert into public.day_status (user_id, "date", complete)
  values (v_uid, p_date, v_complete)
  on conflict (user_id, "date") do update set complete = excluded.complete;

  return v_complete;
end;
$$;
