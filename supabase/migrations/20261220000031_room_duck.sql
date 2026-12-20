-- Sesh Rooms: the Joint Points duck (JT, 2026-12-19).
-- 5 minutes into a live sesh a tiny duck flies across the room with a "5 Joint Points!!!" banner.
-- Whoever clicks it gets 5 Joint Points: once per sesh, and at most 3 ducks a day (so nobody
-- farms points by opening empty rooms).

create table if not exists public.room_duck_catches (
  room_id uuid not null references public.sesh_rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  points integer not null default 5,
  caught_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists room_duck_catches_user_idx on public.room_duck_catches (user_id, caught_at desc);
alter table public.room_duck_catches enable row level security;
drop policy if exists "See your own duck catches" on public.room_duck_catches;
create policy "See your own duck catches" on public.room_duck_catches
  for select to authenticated using (user_id = (select auth.uid()));

-- Returns 'caught', 'already' (this sesh), 'daily_limit', 'too_soon' or 'gone' (room over).
create or replace function public.catch_room_duck(room uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  started timestamptz;
begin
  if uid is null or not public.can_see_room(room) then raise exception 'You''re not in this room'; end if;
  if public.room_locked_out(uid) then return 'gone'; end if;
  select started_at into started from public.sesh_rooms where id = room and status = 'live';
  if started is null then return 'gone'; end if;
  if now() < started + interval '5 minutes' - interval '15 seconds' then return 'too_soon'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 43));
  if exists (select 1 from public.room_duck_catches where room_id = room and user_id = uid) then return 'already'; end if;
  if (select count(*) from public.room_duck_catches
       where user_id = uid and caught_at > now() - interval '24 hours') >= 3 then
    return 'daily_limit';
  end if;
  insert into public.room_duck_catches (room_id, user_id) values (room, uid);
  return 'caught';
end;
$$;
revoke execute on function public.catch_room_duck(uuid) from public, anon;
grant execute on function public.catch_room_duck(uuid) to authenticated;

-- Has this person already caught this room's duck? (So it doesn't fly again after a reload.)
create or replace function public.my_room_duck(room uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.room_duck_catches where room_id = room and user_id = auth.uid());
$$;
revoke execute on function public.my_room_duck(uuid) from public, anon;
grant execute on function public.my_room_duck(uuid) to authenticated;

-- Balance now includes duck points.
create or replace function public.my_points()
returns table (earned integer, spent integer, balance integer)
language sql stable security definer set search_path = '' as $$
  with e as (
    select
      (select count(*)::integer from public.joint_points jp
         join public.strain_logs l on l.id = jp.log_id
        where l.user_id = auth.uid() and jp.giver_id <> auth.uid())
      + (select count(*)::integer from public.strain_logs l where l.user_id = auth.uid())
      + (select coalesce(sum(points), 0)::integer from public.room_duck_catches d where d.user_id = auth.uid()) as n
  ),
  s as (
    select (select coalesce(sum(price), 0) from public.point_purchases where user_id = auth.uid())
         + (select coalesce(sum(price), 0) from public.room_extensions where user_id = auth.uid()) as n
  )
  select e.n, s.n::integer, (e.n - s.n)::integer from e, s;
$$;
revoke execute on function public.my_points() from public, anon;
grant execute on function public.my_points() to authenticated;
