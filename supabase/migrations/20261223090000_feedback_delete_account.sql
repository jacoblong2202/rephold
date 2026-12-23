-- Feedback sent from Settings, and a way for someone to delete their own account.

-- A message from a signed-in person. It can be added but never read back, edited or
-- removed from the app: it is read in the dashboard. It goes when the account goes.
create table public.feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  message    text not null constraint feedback_message_check check (char_length(message) between 1 and 4000),
  -- Where it was sent from: the page, and whether it was the phone app. No device identifiers.
  context    text constraint feedback_context_check check (char_length(context) <= 300),
  created_at timestamptz not null default now()
);

create index feedback_time_idx on public.feedback (created_at desc);

alter table public.feedback enable row level security;

create policy "feedback: add own" on public.feedback for insert to authenticated
  with check ((select auth.uid()) = user_id);

revoke all on public.feedback from anon;
revoke all on public.feedback from authenticated;
grant insert on public.feedback to authenticated;

-- Removes the caller's own account. Every table hangs off auth.users with
-- "on delete cascade", so their rows go with it. It can only ever act on the caller.
create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'Not signed in';
  end if;
  delete from auth.users where id = v_uid;
end;
$$;

revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
