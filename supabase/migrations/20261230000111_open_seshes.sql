-- Open seshes (JT, 2026-12-30): a live sesh is open for any member to join unless the host makes it private.
-- People who join an open sesh watch and chat. Only the host, co-host and people the host invites get on camera.
-- Rooms made before this stay private. Replaces the private-only rule from 2026-12-18.
-- Run after supabase-m10-sesh-schedule.sql. Safe to run twice.

alter table public.sesh_rooms drop constraint if exists sesh_rooms_is_private_check;

-- Open rooms: any signed-in member who isn't banned by the host, kicked from this room or locked out.
create or replace function public.can_see_room(room uuid, uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sesh_rooms r
    where r.id = room
      and (uid in (r.host_id, r.cohost_id)
        or exists (select 1 from public.room_invites i where i.room_id = r.id and i.user_id = uid)
        or public.is_staff(uid)
        or (uid is not null and not r.is_private and r.status = 'live'
            and not exists (select 1 from public.host_bans b where b.host_id = r.host_id and b.banned_id = uid and b.lifted_at is null)
            and not exists (select 1 from public.room_kicks k where k.room_id = r.id and k.user_id = uid)
            and not public.room_locked_out(uid)))
  );
$$;
revoke execute on function public.can_see_room(uuid, uuid) from public, anon;
grant execute on function public.can_see_room(uuid, uuid) to authenticated;

-- Open rooms let anyone in as a 'guest' (watch + chat). When the free video minutes are nearly used up,
-- open rooms stop taking new people who weren't invited.
create or replace function public.room_join_check(room uuid)
returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.sesh_rooms;
begin
  select * into r from public.sesh_rooms where id = room;
  if not found or uid is null then return 'not_found'; end if;
  if r.status <> 'live' or r.ends_at <= now() then return 'ended'; end if;
  if uid = r.host_id then return 'host'; end if;
  if public.room_locked_out(uid) then return 'locked_out'; end if;
  if exists (select 1 from public.host_bans b where b.host_id = r.host_id and b.banned_id = uid and b.lifted_at is null) then
    return 'banned';
  end if;
  if exists (select 1 from public.room_kicks k where k.room_id = room and k.user_id = uid) then return 'kicked'; end if;
  if uid = r.cohost_id then return 'cohost'; end if;
  if exists (select 1 from public.room_invites i where i.room_id = room and i.user_id = uid) then
    -- A locked room keeps out anyone who isn't already inside (the server checks who's connected).
    return case when r.locked then 'guest_locked' else 'guest' end;
  end if;
  if not r.is_private then
    if (select state from public.video_budget()) = 'paused' then return 'paused'; end if;
    return case when r.locked then 'guest_locked' else 'guest' end;
  end if;
  return 'not_invited';
end;
$$;
revoke execute on function public.room_join_check(uuid) from public, anon;
grant execute on function public.room_join_check(uuid) to authenticated;

-- Who may be on camera: the host, the co-host and people the host invited.
create or replace function public.room_camera_ok(room uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.room_join_check(room) in ('host', 'cohost', 'guest', 'guest_locked')
    and exists (
      select 1 from public.sesh_rooms r where r.id = room
        and (auth.uid() in (r.host_id, r.cohost_id)
          or exists (select 1 from public.room_invites i where i.room_id = r.id and i.user_id = auth.uid()))
    );
$$;
revoke execute on function public.room_camera_ok(uuid) from public, anon;
grant execute on function public.room_camera_ok(uuid) to authenticated;

-- Host switches the room between open and private.
create or replace function public.set_room_privacy(room uuid, make_private boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_room_host(room) then raise exception 'Only the host can change that'; end if;
  update public.sesh_rooms set is_private = make_private where id = room and status = 'live';
end;
$$;
revoke execute on function public.set_room_privacy(uuid, boolean) from public, anon;
grant execute on function public.set_room_privacy(uuid, boolean) to authenticated;

-- Host invites someone who's watching an open sesh on camera (they don't have to be in the host's circle).
create or replace function public.invite_viewer(room uuid, them uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare r public.sesh_rooms;
begin
  if not public.is_room_host(room) then raise exception 'Only the host can invite people on camera'; end if;
  select * into r from public.sesh_rooms where id = room and status = 'live';
  if not found then raise exception 'This Sesh Room has ended'; end if;
  if not public.can_see_room(room, them) then raise exception 'They can''t join this room'; end if;
  if them in (r.host_id, r.cohost_id) then return 'already'; end if;
  insert into public.room_invites (room_id, user_id, invited_by) values (room, them, auth.uid()) on conflict do nothing;
  return 'invited';
end;
$$;
revoke execute on function public.invite_viewer(uuid, uuid) from public, anon;
grant execute on function public.invite_viewer(uuid, uuid) to authenticated;

-- Scheduled seshes are open too unless the host picks private. Ones already scheduled stay private.
alter table public.sesh_schedule add column if not exists is_private boolean not null default true;
alter table public.sesh_schedule alter column is_private set default false;

drop function if exists public.schedule_sesh(text, smallint, timestamptz);
create or replace function public.schedule_sesh(title text, topic smallint, starts timestamptz, make_private boolean default false)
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
  if public.room_locked_out(uid) then raise exception 'You can''t host Sesh Rooms right now.'; end if;
  insert into public.sesh_schedule (host_id, title, topic_id, starts_at, is_private)
    values (uid, clean, topic, starts, coalesce(make_private, false)) returning id into new_id;
  return new_id;
end;
$$;
revoke execute on function public.schedule_sesh(text, smallint, timestamptz, boolean) from public, anon;
grant execute on function public.schedule_sesh(text, smallint, timestamptz, boolean) to authenticated;

drop function if exists public.upcoming_seshes(smallint);
create or replace function public.upcoming_seshes(topic smallint default null)
returns table (
  id uuid, title text, topic_id smallint, topic text, host_username text, host_avatar text,
  starts_at timestamptz, is_mine boolean, is_friend boolean, interested integer, im_in boolean, is_private boolean
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, s.topic_id, t.name, p.username, a.image_path, s.starts_at,
         s.host_id = auth.uid(),
         public.are_friends(auth.uid(), s.host_id),
         (select count(*) from public.sesh_schedule_interest i where i.schedule_id = s.id)::integer,
         exists (select 1 from public.sesh_schedule_interest i where i.schedule_id = s.id and i.user_id = auth.uid()),
         s.is_private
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
