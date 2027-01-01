-- Groups: a few people who can see how each other's week is going.
--
-- What a member of your group can see of you, and nothing else: your name and photo, your
-- streak, how many days this week counted, and how many workouts you finished this week.
-- Never weight, food, lifts or habits. People have different goals, so the table ranks on
-- the share of days that counted against each person's own plan.
--
-- Nobody reads or writes these tables directly. Everything goes through the functions
-- below, which check that the caller is a member before answering.

create table public.groups (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(btrim(name)) between 1 and 30),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id  uuid not null references public.groups (id) on delete cascade,
  user_id   uuid not null references auth.users (id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

-- One code lets one person in, and runs out after a week.
create table public.group_invites (
  code       text primary key,
  group_id   uuid not null references public.groups (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by    uuid references auth.users (id) on delete set null,
  used_at    timestamptz
);

-- Wrong codes typed in, so codes can't be guessed at speed.
create table public.group_join_tries (
  user_id  uuid not null references auth.users (id) on delete cascade,
  tried_at timestamptz not null default now()
);

create index groups_created_by_idx       on public.groups (created_by);
create index group_members_user_idx      on public.group_members (user_id);
create index group_invites_group_idx     on public.group_invites (group_id);
create index group_invites_creator_idx   on public.group_invites (created_by, created_at desc);
create index group_invites_used_by_idx   on public.group_invites (used_by);
create index group_join_tries_user_idx   on public.group_join_tries (user_id, tried_at desc);

alter table public.groups           enable row level security;
alter table public.group_members    enable row level security;
alter table public.group_invites    enable row level security;
alter table public.group_join_tries enable row level security;

revoke all on public.groups, public.group_members, public.group_invites, public.group_join_tries
  from public, anon, authenticated;

-- A group with nobody left in it goes.
create function public.group_drop_empty() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  delete from public.groups g
   where g.id = old.group_id
     and not exists (select 1 from public.group_members m where m.group_id = old.group_id);
  return null;
end;
$$;

revoke all on function public.group_drop_empty() from public, anon, authenticated;

create trigger group_drop_empty after delete on public.group_members
  for each row execute function public.group_drop_empty();

-- ────────────────────────────────────────────────────────── functions ──

create function public.create_group(p_name text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_id  uuid;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  if (select count(*) from public.group_members m where m.user_id = v_uid) >= 5 then
    raise exception 'too many groups';
  end if;
  insert into public.groups (name, created_by) values (btrim(p_name), v_uid) returning id into v_id;
  insert into public.group_members (group_id, user_id) values (v_id, v_uid);
  return v_id;
end;
$$;

create function public.my_groups()
returns table (id uuid, name text, members integer)
language sql stable security definer set search_path = ''
as $$
  select g.id, g.name,
         (select count(*)::integer from public.group_members x where x.group_id = g.id)
    from public.group_members m
    join public.groups g on g.id = m.group_id
   where m.user_id = (select auth.uid())
   order by m.joined_at, g.id;
$$;

-- A fresh code for one more person. Eight characters, with none that read alike.
create function public.group_invite(p_group uuid) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code  text;
  v_at    integer;
begin
  if v_uid is null or not exists (
    select 1 from public.group_members m where m.group_id = p_group and m.user_id = v_uid
  ) then
    raise exception 'not a member';
  end if;
  if (select count(*) from public.group_members m where m.group_id = p_group) >= 12 then
    raise exception 'group full';
  end if;
  if (select count(*) from public.group_invites i
       where i.created_by = v_uid and i.created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many invites';
  end if;
  loop
    -- The random bytes of a fresh id. Bytes 6 to 9 carry its version and are left out.
    v_bytes := uuid_send(gen_random_uuid());
    v_code := '';
    foreach v_at in array array[0, 1, 2, 3, 4, 5, 10, 11] loop
      v_code := v_code || substr(v_chars, get_byte(v_bytes, v_at) % 31 + 1, 1);
    end loop;
    begin
      insert into public.group_invites (code, group_id, created_by) values (v_code, p_group, v_uid);
      return v_code;
    exception when unique_violation then
      null; -- Taken. Try another.
    end;
  end loop;
end;
$$;

-- Joins with a code. Answers the group, or null when the code is wrong, used or run out.
create function public.join_group(p_code text) returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_code  text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_group uuid;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  if (select count(*) from public.group_join_tries t
       where t.user_id = v_uid and t.tried_at > now() - interval '1 hour') >= 10 then
    raise exception 'too many tries';
  end if;

  select i.group_id into v_group
    from public.group_invites i
   where i.code = v_code and i.used_by is null and i.expires_at > now()
     for update;

  if v_group is null then
    insert into public.group_join_tries (user_id) values (v_uid);
    return null;
  end if;
  if exists (select 1 from public.group_members m where m.group_id = v_group and m.user_id = v_uid) then
    return v_group;
  end if;
  if (select count(*) from public.group_members m where m.group_id = v_group) >= 12 then
    raise exception 'group full';
  end if;
  if (select count(*) from public.group_members m where m.user_id = v_uid) >= 5 then
    raise exception 'too many groups';
  end if;

  insert into public.group_members (group_id, user_id) values (v_group, v_uid);
  update public.group_invites set used_by = v_uid, used_at = now() where code = v_code;
  return v_group;
end;
$$;

create function public.leave_group(p_group uuid) returns void
language sql security definer set search_path = ''
as $$
  delete from public.group_members m where m.group_id = p_group and m.user_id = (select auth.uid());
$$;

-- One person's streak, by the same rule as get_streak. Only the functions here may call it.
create function public.streak_of(p_user uuid, p_today date) returns integer
language sql stable security definer set search_path = ''
as $$
  with held as (
    select d."date", d.complete,
           row_number() over (order by d."date" desc) as rn
      from public.day_status d
     where d.user_id = p_user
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

-- The group's week, a row for each member. `days_due` is the days of this week that could
-- have counted so far: today is left out until it counts, and so are days before the
-- person joined the app.
create function public.group_table(p_group uuid, p_today date)
returns table (
  user_id      uuid,
  name         text,
  avatar       text,
  me           boolean,
  streak       integer,
  days_counted integer,
  days_due     integer,
  workouts     integer
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  -- The caller says what day it is where they are. It can't be far from the server's.
  v_today date := case when abs(p_today - current_date) <= 1 then p_today else current_date end;
  v_week  date := date_trunc('week', v_today::timestamp)::date;
begin
  if v_uid is null or not exists (
    select 1 from public.group_members m where m.group_id = p_group and m.user_id = v_uid
  ) then
    raise exception 'not a member';
  end if;

  return query
  select m.user_id,
         p.display_name,
         p.avatar,
         m.user_id = v_uid,
         public.streak_of(m.user_id, v_today),
         c.counted,
         greatest(
           (v_today - greatest(v_week, p.created_at::date)) + case when c.today then 1 else 0 end,
           c.counted
         )::integer,
         (select count(*)::integer from public.workout_sessions s
           where s.user_id = m.user_id and s.completed_at is not null
             and s."date" between v_week and v_today)
    from public.group_members m
    join public.profiles p on p.id = m.user_id
    cross join lateral (
      select count(*) filter (where d.complete)::integer as counted,
             coalesce(bool_or(d.complete and d."date" = v_today), false) as today
        from public.day_status d
       where d.user_id = m.user_id and d."date" between v_week and v_today
    ) c
   where m.group_id = p_group
   order by m.joined_at, m.user_id;
end;
$$;

revoke all on function
  public.create_group(text), public.my_groups(), public.group_invite(uuid), public.join_group(text),
  public.leave_group(uuid), public.streak_of(uuid, date), public.group_table(uuid, date)
  from public, anon, authenticated;

grant execute on function
  public.create_group(text), public.my_groups(), public.group_invite(uuid), public.join_group(text),
  public.leave_group(uuid), public.group_table(uuid, date)
  to authenticated;
