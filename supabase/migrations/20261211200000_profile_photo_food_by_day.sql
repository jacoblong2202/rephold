-- A small profile photo, kept in the person's own profile row so the existing
-- own-row rule is all that guards it. The app shrinks it before saving.
alter table public.profiles
  add column avatar text
  check (avatar is null or (char_length(avatar) <= 60000 and avatar like 'data:image/%'));

-- One row per day of food, so a month or a year can be charted without
-- downloading every entry. Runs as the caller, so RLS applies.
create or replace function public.food_by_day(p_from date, p_to date)
returns table (
  date date,
  calories integer,
  protein_g integer,
  carbs_g integer,
  fat_g integer,
  entries integer,
  with_calories integer
)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    l.date,
    coalesce(sum(l.calories), 0)::integer,
    coalesce(sum(l.grams), 0)::integer,
    coalesce(sum(l.carbs_g), 0)::integer,
    coalesce(sum(l.fat_g), 0)::integer,
    count(*)::integer,
    count(l.calories)::integer
  from public.protein_logs l
  where l.user_id = (select auth.uid())
    and l.date between p_from and p_to
  group by l.date
  order by l.date;
$$;

revoke all on function public.food_by_day(date, date) from public, anon;
grant execute on function public.food_by_day(date, date) to authenticated;
