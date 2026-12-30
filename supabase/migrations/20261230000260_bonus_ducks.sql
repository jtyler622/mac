-- Bonus ducks (JT, 2026-12-30): the regular ducks fly slower so the sign can be read, and fast ducks
-- show up at random times once you've been in a sesh 5 minutes. A fast duck pays 1 Joint Point.
-- Bonus catches go in room_duck_catches as duck 100, 101, ..., so they count everywhere duck points count.
-- Run after supabase-m8-welcome-duck.sql. Safe to run twice.

-- The 15-a-day duck limit is for the regular ducks only.
create or replace function public.catch_room_duck(room uuid, which smallint default 1)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.sesh_rooms;
  at_sec constant integer[] := array[10, 180, 600, 900, 1500, 2100]; -- ducks 0-5
  pts constant integer[] := array[5, 5, 5, 12, 15, 15];
begin
  if uid is null or not public.can_see_room(room) then raise exception 'You''re not in this room'; end if;
  if which is null or which < 0 or which > 5 then raise exception 'No such duck'; end if;
  if public.room_locked_out(uid) then return 'gone'; end if;
  select * into r from public.sesh_rooms where id = room and status = 'live';
  if not found then return 'gone'; end if;
  if now() < r.started_at + make_interval(secs => at_sec[which + 1]) - interval '5 seconds' then return 'too_soon'; end if;
  if which > 0 and r.on_camera + r.watching < 2 then return 'alone'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 43));
  if exists (select 1 from public.room_duck_catches where room_id = room and user_id = uid and duck = which) then
    return 'already';
  end if;
  if which = 0 and exists (select 1 from public.room_duck_catches
       where user_id = uid and duck = 0 and caught_at > now() - interval '24 hours') then
    return 'welcome_used';
  end if;
  if (select count(*) from public.room_duck_catches
       where user_id = uid and duck < 100 and caught_at > now() - interval '24 hours') >= 15 then
    return 'daily_limit';
  end if;
  insert into public.room_duck_catches (room_id, user_id, duck, points) values (room, uid, which, pts[which + 1]);
  return 'caught';
end;
$$;
revoke execute on function public.catch_room_duck(uuid, smallint) from public, anon;
grant execute on function public.catch_room_duck(uuid, smallint) to authenticated;

-- A fast bonus duck: 1 Joint Point. The room must be 5+ minutes in with 2+ people, one catch every
-- 3 minutes at most, and 10 a day. Returns 'caught', 'too_soon', 'alone', 'wait', 'daily_limit' or 'gone'.
create or replace function public.catch_bonus_duck(room uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.sesh_rooms;
  next_duck smallint;
begin
  if uid is null or not public.can_see_room(room) then raise exception 'You''re not in this room'; end if;
  if public.room_locked_out(uid) then return 'gone'; end if;
  select * into r from public.sesh_rooms where id = room and status = 'live';
  if not found then return 'gone'; end if;
  if now() < r.started_at + interval '5 minutes' then return 'too_soon'; end if;
  if r.on_camera + r.watching < 2 then return 'alone'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 43));
  if exists (select 1 from public.room_duck_catches
       where user_id = uid and duck >= 100 and caught_at > now() - interval '3 minutes') then
    return 'wait';
  end if;
  if (select count(*) from public.room_duck_catches
       where user_id = uid and duck >= 100 and caught_at > now() - interval '24 hours') >= 10 then
    return 'daily_limit';
  end if;
  select greatest(100, coalesce(max(duck) + 1, 100))::smallint into next_duck
    from public.room_duck_catches where room_id = room and user_id = uid and duck >= 100;
  insert into public.room_duck_catches (room_id, user_id, duck, points) values (room, uid, next_duck, 1);
  return 'caught';
end;
$$;
revoke execute on function public.catch_bonus_duck(uuid) from public, anon;
grant execute on function public.catch_bonus_duck(uuid) to authenticated;

notify pgrst, 'reload schema';
