-- Sesh Rooms, JT 2026-12-19 (later that night):
-- * Five ducks per sesh: at 5, 10, 15, 25 and 35 minutes, worth 5, 5, 12, 15 and 15 Joint Points.
--   Ducks only pay when at least 2 people are in the room (so nobody farms points alone),
--   and at most 15 ducks a day.
-- * Extra time is now 20 Joint Points = 25 more minutes, and whoever buys it gets 12 Joint Points back.

-- Several ducks per room now.
alter table public.room_duck_catches add column if not exists duck smallint not null default 1;
alter table public.room_duck_catches drop constraint if exists room_duck_catches_pkey;
alter table public.room_duck_catches add primary key (room_id, user_id, duck);

drop function if exists public.catch_room_duck(uuid);
-- Returns 'caught', 'already', 'daily_limit', 'too_soon', 'alone' or 'gone'.
create or replace function public.catch_room_duck(room uuid, which smallint default 1)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.sesh_rooms;
  at_min constant integer[] := array[5, 10, 15, 25, 35];
  pts constant integer[] := array[5, 5, 12, 15, 15];
begin
  if uid is null or not public.can_see_room(room) then raise exception 'You''re not in this room'; end if;
  if which is null or which < 1 or which > 5 then raise exception 'No such duck'; end if;
  if public.room_locked_out(uid) then return 'gone'; end if;
  select * into r from public.sesh_rooms where id = room and status = 'live';
  if not found then return 'gone'; end if;
  if now() < r.started_at + make_interval(mins => at_min[which]) - interval '15 seconds' then return 'too_soon'; end if;
  if r.on_camera + r.watching < 2 then return 'alone'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 43));
  if exists (select 1 from public.room_duck_catches where room_id = room and user_id = uid and duck = which) then
    return 'already';
  end if;
  if (select count(*) from public.room_duck_catches
       where user_id = uid and caught_at > now() - interval '24 hours') >= 15 then
    return 'daily_limit';
  end if;
  insert into public.room_duck_catches (room_id, user_id, duck, points) values (room, uid, which, pts[which]);
  return 'caught';
end;
$$;
revoke execute on function public.catch_room_duck(uuid, smallint) from public, anon;
grant execute on function public.catch_room_duck(uuid, smallint) to authenticated;

-- Which of this room's ducks you've already caught (so they don't fly again after a reload).
drop function if exists public.my_room_duck(uuid);
create or replace function public.my_room_ducks(room uuid)
returns smallint[]
language sql stable security definer set search_path = '' as $$
  select coalesce(array_agg(duck order by duck), '{}') from public.room_duck_catches
   where room_id = room and user_id = auth.uid();
$$;
revoke execute on function public.my_room_ducks(uuid) from public, anon;
grant execute on function public.my_room_ducks(uuid) to authenticated;

-- Extra time: 12 Joint Points back to the buyer.
alter table public.room_extensions add column if not exists bonus integer not null default 0;

create or replace function public.my_points()
returns table (earned integer, spent integer, balance integer)
language sql stable security definer set search_path = '' as $$
  with e as (
    select
      (select count(*)::integer from public.joint_points jp
         join public.strain_logs l on l.id = jp.log_id
        where l.user_id = auth.uid() and jp.giver_id <> auth.uid())
      + (select count(*)::integer from public.strain_logs l where l.user_id = auth.uid())
      + (select coalesce(sum(points), 0)::integer from public.room_duck_catches d where d.user_id = auth.uid())
      + (select coalesce(sum(bonus), 0)::integer from public.room_extensions x where x.user_id = auth.uid()) as n
  ),
  s as (
    select (select coalesce(sum(price), 0) from public.point_purchases where user_id = auth.uid())
         + (select coalesce(sum(price), 0) from public.room_extensions where user_id = auth.uid()) as n
  )
  select e.n, s.n::integer, (e.n - s.n)::integer from e, s;
$$;
revoke execute on function public.my_points() from public, anon;
grant execute on function public.my_points() to authenticated;

-- Returns 'extended' or 'short' (not enough Joint Points). Raises if the room is over.
create or replace function public.extend_sesh_room(room uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  bal integer;
  price constant integer := 20;
  mins constant integer := 25;
  bonus constant integer := 12;
begin
  if uid is null or not public.can_see_room(room) then raise exception 'You''re not in this room'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 42));
  if not exists (select 1 from public.sesh_rooms where id = room and status = 'live') then
    raise exception 'This Sesh Room has ended';
  end if;
  if (select state from public.video_budget()) = 'paused' then
    raise exception 'We''re at this month''s free video limit, so rooms can''t get extra time right now.';
  end if;
  select balance into bal from public.my_points();
  if bal < price then return 'short'; end if;
  insert into public.room_extensions (room_id, user_id, price, minutes, bonus) values (room, uid, price, mins, bonus);
  -- Time added after the clock ran out counts from now.
  update public.sesh_rooms set ends_at = greatest(ends_at, now()) + make_interval(mins => mins) where id = room;
  return 'extended';
end;
$$;
revoke execute on function public.extend_sesh_room(uuid) from public, anon;
grant execute on function public.extend_sesh_room(uuid) to authenticated;
