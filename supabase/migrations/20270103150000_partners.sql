-- Partners: two people who show each other everything that matters day to day.
--
-- A partner is one person, invited on purpose with a code. Unlike a group, partners see each
-- other's food (calories, protein and fat against their targets), training (the week, today's
-- workout and the weight lifted) and body weight over the last 30 days, as well as the name,
-- photo and streak a group shows. The owner chose on 2 January 2027 that this is shared as
-- soon as two people become partners; the invite and the Social page say so. Groups are
-- unchanged and still show none of it.
--
-- Nobody reads or writes these tables directly. Everything goes through the functions below.

create table public.partners (
  -- The lower id first, so a pair has one row whoever invited whom.
  user_a     uuid not null references auth.users (id) on delete cascade,
  user_b     uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_a, user_b),
  constraint partners_order_check check (user_a < user_b),
  -- One partner each.
  constraint partners_a_once unique (user_a),
  constraint partners_b_once unique (user_b)
);

-- One code makes one pair, and runs out after a week.
create table public.partner_invites (
  code       text primary key,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_by    uuid references auth.users (id) on delete set null,
  used_at    timestamptz
);

create index partner_invites_creator_idx on public.partner_invites (created_by, created_at desc);
create index partner_invites_used_by_idx on public.partner_invites (used_by);

alter table public.partners        enable row level security;
alter table public.partner_invites enable row level security;

revoke all on public.partners, public.partner_invites from public, anon, authenticated;

-- ────────────────────────────────────────────────────────── functions ──

-- The caller's partner, or null.
create function public.partner_of(p_user uuid) returns uuid
language sql stable security definer set search_path = ''
as $$
  select case when p.user_a = p_user then p.user_b else p.user_a end
    from public.partners p
   where p.user_a = p_user or p.user_b = p_user
   limit 1;
$$;

-- A fresh code for a partner. Eight characters, with none that read alike.
create function public.partner_invite() returns text
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid   uuid := (select auth.uid());
  v_chars constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_bytes bytea;
  v_code  text;
  v_at    integer;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  if public.partner_of(v_uid) is not null then
    raise exception 'has partner';
  end if;
  if (select count(*) from public.partner_invites i
       where i.created_by = v_uid and i.created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many invites';
  end if;
  loop
    v_bytes := uuid_send(gen_random_uuid());
    v_code := '';
    foreach v_at in array array[0, 1, 2, 3, 4, 5, 10, 11] loop
      v_code := v_code || substr(v_chars, get_byte(v_bytes, v_at) % 31 + 1, 1);
    end loop;
    -- A group code and a partner code are typed into different boxes, but never alike.
    if exists (select 1 from public.group_invites g where g.code = v_code) then
      continue;
    end if;
    begin
      insert into public.partner_invites (code, created_by) values (v_code, v_uid);
      return v_code;
    exception when unique_violation then
      null; -- Taken. Try another.
    end;
  end loop;
end;
$$;

-- Pairs up with a code. True when it worked, false when the code is wrong, used or run out.
create function public.join_partner(p_code text) returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid  uuid := (select auth.uid());
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  v_from uuid;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  if (select count(*) from public.group_join_tries t
       where t.user_id = v_uid and t.tried_at > now() - interval '1 hour') >= 10 then
    raise exception 'too many tries';
  end if;

  select i.created_by into v_from
    from public.partner_invites i
   where i.code = v_code and i.used_by is null and i.expires_at > now()
     for update;

  if v_from is null then
    insert into public.group_join_tries (user_id) values (v_uid);
    return false;
  end if;
  if v_from = v_uid then
    raise exception 'own code';
  end if;
  if public.partner_of(v_uid) is not null then
    raise exception 'has partner';
  end if;
  if public.partner_of(v_from) is not null then
    raise exception 'partner taken';
  end if;

  insert into public.partners (user_a, user_b) values (least(v_uid, v_from), greatest(v_uid, v_from));
  update public.partner_invites set used_by = v_uid, used_at = now() where code = v_code;
  return true;
end;
$$;

-- Ends it for both. Each stops seeing the other at once.
create function public.leave_partner() returns void
language sql security definer set search_path = ''
as $$
  delete from public.partners p where p.user_a = (select auth.uid()) or p.user_b = (select auth.uid());
$$;

-- The first workout planned for a person's day, by the rule in lib/schedule.ts: the weekly
-- plan, less anything moved away or skipped, plus anything moved onto the day.
create function public.planned_on(p_user uuid, p_date date) returns text
language sql stable security definer set search_path = ''
as $$
  select w.name
    from public.workouts w
   where w.user_id = p_user
     and (
       exists (select 1 from public.workout_moves m
                where m.user_id = p_user and m.workout_id = w.id and m.to_date = p_date)
       or (
         extract(dow from p_date)::integer = any (w.weekdays)
         and not exists (select 1 from public.workout_moves m
                          where m.user_id = p_user and m.workout_id = w.id and m.from_date = p_date)
       )
     )
   order by w.position, w.created_at
   limit 1;
$$;

-- The caller and their partner, the caller first. No rows without a partner.
create function public.partner_view(p_today date)
returns table (
  user_id        uuid,
  name           text,
  avatar         text,
  me             boolean,
  streak         integer,
  -- Today.
  planned_today  text,
  trained_today  boolean,
  session_today  text,
  calories       numeric,
  calorie_target integer,
  protein        numeric,
  protein_target integer,
  fat            numeric,
  fat_target     integer,
  -- Monday to Sunday: 'done' a workout finished, 'planned' one still to come, 'rest' neither.
  week           text[],
  lifted_kg      numeric,
  -- Weigh-ins over the last 30 days, oldest first: [{"d": "2027-01-02", "kg": 82.4}].
  weights        jsonb
)
language plpgsql stable security definer set search_path = ''
as $$
declare
  v_uid     uuid := (select auth.uid());
  v_today   date := case when abs(p_today - current_date) <= 1 then p_today else current_date end;
  v_week    date := date_trunc('week', v_today::timestamp)::date;
  v_partner uuid;
begin
  if v_uid is null then
    raise exception 'not signed in';
  end if;
  v_partner := public.partner_of(v_uid);
  if v_partner is null then
    return;
  end if;

  return query
  select u.id,
         p.display_name,
         p.avatar,
         u.id = v_uid,
         public.streak_of(u.id, v_today),
         public.planned_on(u.id, v_today),
         exists (select 1 from public.workout_sessions s
                  where s.user_id = u.id and s."date" = v_today and s.completed_at is not null),
         (select s.workout_name from public.workout_sessions s
           where s.user_id = u.id and s."date" = v_today
           order by (s.completed_at is not null) desc, s.started_at desc limit 1),
         f.calories,
         p.calorie_target::integer,
         f.protein,
         p.protein_target_g::integer,
         f.fat,
         p.fat_target_g::integer,
         (select array_agg(
                   case
                     when exists (select 1 from public.workout_sessions s
                                   where s.user_id = u.id and s."date" = d::date and s.completed_at is not null)
                       then 'done'
                     when d::date >= v_today and public.planned_on(u.id, d::date) is not null then 'planned'
                     else 'rest'
                   end order by d)
            from generate_series(v_week::timestamp, v_week + 6, interval '1 day') d),
         (select coalesce(sum(l.reps * l.weight_kg), 0)::numeric
            from public.set_logs l
            join public.workout_sessions s on s.id = l.session_id
           where s.user_id = u.id and s.completed_at is not null and s."date" between v_week and v_today),
         (select coalesce(jsonb_agg(jsonb_build_object('d', b."date", 'kg', b.weight_kg) order by b."date", b.created_at), '[]'::jsonb)
            from public.body_weights b
           where b.user_id = u.id and b."date" between v_today - 30 and v_today)
    from unnest(array[v_uid, v_partner]) with ordinality as u (id, at)
    join public.profiles p on p.id = u.id
    cross join lateral (
      select coalesce(sum(l.calories), 0)::numeric as calories,
             coalesce(sum(l.grams), 0)::numeric    as protein,
             coalesce(sum(l.fat_g), 0)::numeric    as fat
        from public.protein_logs l
       where l.user_id = u.id and l."date" = v_today
    ) f
   order by u.at;
end;
$$;

revoke all on function
  public.partner_of(uuid), public.partner_invite(), public.join_partner(text), public.leave_partner(),
  public.planned_on(uuid, date), public.partner_view(date)
  from public, anon, authenticated;

grant execute on function
  public.partner_invite(), public.join_partner(text), public.leave_partner(), public.partner_view(date)
  to authenticated;
