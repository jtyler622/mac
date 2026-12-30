-- Live Sesh schedule (JT, 2026-12-29): hosts put an upcoming live sesh on the calendar with a topic and a
-- start time, and everyone signed in sees a countdown to it, by topic. Rooms stay private: people who
-- aren't the host's friends are told to ask the host for an invite.
-- Run after supabase-m9-room-topic-requests.sql. Safe to run twice.

create table if not exists public.sesh_schedule (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(title) between 3 and 80),
  topic_id smallint not null references public.room_topics (id),
  starts_at timestamptz not null,
  canceled_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists sesh_schedule_upcoming_idx on public.sesh_schedule (starts_at) where canceled_at is null;
alter table public.sesh_schedule enable row level security;
revoke all on public.sesh_schedule from anon, authenticated;

-- "I'm in": people who want to come. The host sees the count.
create table if not exists public.sesh_schedule_interest (
  schedule_id uuid not null references public.sesh_schedule (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (schedule_id, user_id)
);
alter table public.sesh_schedule_interest enable row level security;
revoke all on public.sesh_schedule_interest from anon, authenticated;

create or replace function public.are_friends(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and ((f.requester_id = a and f.addressee_id = b) or (f.requester_id = b and f.addressee_id = a))
  );
$$;
revoke execute on function public.are_friends(uuid, uuid) from public, anon, authenticated;

-- Returns the new schedule id. Start time must be 10 minutes to 30 days away; 3 upcoming per host.
create or replace function public.schedule_sesh(title text, topic smallint, starts timestamptz)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  clean text := regexp_replace(trim(coalesce(title, '')), '\s+', ' ', 'g');
  problem text;
  new_id uuid;
begin
  if uid is null then raise exception 'Sign in to schedule a sesh'; end if;
  if char_length(clean) < 3 then raise exception 'Give your sesh a name (3 characters or more).'; end if;
  if char_length(clean) > 80 then raise exception 'Keep the name under 80 characters.'; end if;
  problem := public.room_text_problem(clean);
  if problem is not null then raise exception '%', problem; end if;
  if not exists (select 1 from public.room_topics where id = topic) then raise exception 'Pick the topic you''re chatting about.'; end if;
  if starts is null or starts < now() + interval '10 minutes' then raise exception 'Pick a time at least 10 minutes from now.'; end if;
  if starts > now() + interval '30 days' then raise exception 'Pick a time within the next 30 days.'; end if;
  if (select count(*) from public.sesh_schedule s where s.host_id = uid and s.canceled_at is null and s.starts_at > now()) >= 3 then
    raise exception 'You already have 3 seshes coming up. Cancel one to add another.';
  end if;
  if public.room_locked_out(uid) then
    raise exception 'You can''t host Sesh Rooms right now.';
  end if;
  insert into public.sesh_schedule (host_id, title, topic_id, starts_at) values (uid, clean, topic, starts) returning id into new_id;
  return new_id;
end;
$$;
revoke execute on function public.schedule_sesh(text, smallint, timestamptz) from public, anon;
grant execute on function public.schedule_sesh(text, smallint, timestamptz) to authenticated;

create or replace function public.cancel_scheduled_sesh(sched uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.sesh_schedule set canceled_at = now() where id = sched and host_id = auth.uid() and canceled_at is null;
$$;
revoke execute on function public.cancel_scheduled_sesh(uuid) from public, anon;
grant execute on function public.cancel_scheduled_sesh(uuid) to authenticated;

-- Toggle "I'm in". Returns true when you're now in.
create or replace function public.toggle_sesh_interest(sched uuid)
returns boolean
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Sign in first'; end if;
  if not exists (select 1 from public.sesh_schedule s where s.id = sched and s.canceled_at is null and s.starts_at > now() - interval '1 hour') then
    raise exception 'That sesh isn''t on the schedule anymore';
  end if;
  if exists (select 1 from public.sesh_schedule s where s.id = sched and s.host_id = uid) then raise exception 'It''s your sesh!'; end if;
  delete from public.sesh_schedule_interest where schedule_id = sched and user_id = uid;
  if found then return false; end if;
  insert into public.sesh_schedule_interest (schedule_id, user_id) values (sched, uid);
  return true;
end;
$$;
revoke execute on function public.toggle_sesh_interest(uuid) from public, anon;
grant execute on function public.toggle_sesh_interest(uuid) to authenticated;

-- Everything coming up (and anything that started in the last hour), soonest first. Friends' seshes first
-- when they start at the same time. Optional topic filter.
create or replace function public.upcoming_seshes(topic smallint default null)
returns table (
  id uuid, title text, topic_id smallint, topic text, host_username text, host_avatar text,
  starts_at timestamptz, is_mine boolean, is_friend boolean, interested integer, im_in boolean
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, s.topic_id, t.name, p.username, a.image_path, s.starts_at,
         s.host_id = auth.uid(),
         public.are_friends(auth.uid(), s.host_id),
         (select count(*) from public.sesh_schedule_interest i where i.schedule_id = s.id)::integer,
         exists (select 1 from public.sesh_schedule_interest i where i.schedule_id = s.id and i.user_id = auth.uid())
  from public.sesh_schedule s
  join public.room_topics t on t.id = s.topic_id
  join public.profiles p on p.id = s.host_id
  left join public.avatars a on a.id = p.avatar_id
  where auth.uid() is not null and s.canceled_at is null
    and s.starts_at > now() - interval '1 hour' and s.starts_at < now() + interval '30 days'
    and (topic is null or s.topic_id = topic)
  order by s.starts_at, public.are_friends(auth.uid(), s.host_id) desc
  limit 60;
$$;
revoke execute on function public.upcoming_seshes(smallint) from public, anon;
grant execute on function public.upcoming_seshes(smallint) to authenticated;

notify pgrst, 'reload schema';
