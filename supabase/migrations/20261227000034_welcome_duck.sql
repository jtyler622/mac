-- Sesh Rooms ducks, JT 2026-12-26: a welcome duck 10 seconds into a sesh (5 Joint Points, crosses in
-- 6.7 s) so people see one right away, and the 5-minute duck moves to 3 minutes.
-- Schedule: duck 0 = 10 s (5), 1 = 3 min (5), 2 = 10 min (5), 3 = 15 min (12), 4 = 25 min (15), 5 = 35 min (15).
-- The welcome duck pays even if you're alone in the room, but only once a day (so reopening rooms
-- doesn't farm points). The others still need 2+ people, and the 15-a-day cap covers all of them.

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
       where user_id = uid and caught_at > now() - interval '24 hours') >= 15 then
    return 'daily_limit';
  end if;
  insert into public.room_duck_catches (room_id, user_id, duck, points) values (room, uid, which, pts[which + 1]);
  return 'caught';
end;
$$;
revoke execute on function public.catch_room_duck(uuid, smallint) from public, anon;
grant execute on function public.catch_room_duck(uuid, smallint) to authenticated;
