-- The landing page's email list. Anyone can add an address; nobody can read the list
-- through the API. It is read from the dashboard, or by the service role.

create table public.waitlist (
  id         uuid primary key default gen_random_uuid(),
  email      text not null unique
             check (
               char_length(email) between 3 and 254
               and email = lower(email)
               and email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'
             ),
  -- Which page the address was left on.
  source     text not null default 'welcome' check (char_length(source) <= 40),
  created_at timestamptz not null default now()
);

alter table public.waitlist enable row level security;

-- Insert only. With no select policy, an address that is already there can't be looked up.
create policy "waitlist: anyone can join" on public.waitlist for insert to anon, authenticated
  with check (true);

revoke all on public.waitlist from anon, authenticated;
grant insert on public.waitlist to anon, authenticated;
