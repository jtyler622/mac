-- "How High Are You?" round 2 (JT 2026-12-26): after picking, people choose whether to
-- Share it. Shared = it shows next to their username for everyone (feed, posts,
-- comments, Sesh Rooms). Not shared = only they see it.
alter table public.high_levels add column if not exists shared boolean not null default false;

-- Someone's level right now, or null: not set, older than 24 hours, or not shared
-- (you always see your own).
create or replace function public.high_level_of(uid uuid)
returns smallint
language sql stable security definer set search_path = '' as $$
  select h.level from public.high_levels h
  where h.user_id = uid and h.set_at > now() - interval '24 hours'
    and (h.shared or h.user_id = auth.uid());
$$;

-- Levels for a list of usernames (posts, comments, Sesh Rooms show usernames).
create or replace function public.high_levels_for(names text[])
returns table (username text, level smallint)
language sql stable security definer set search_path = '' as $$
  select p.username, public.high_level_of(p.id)
  from public.profiles p
  where lower(p.username) in (select lower(n) from unnest(names[1:200]) n)
    and public.high_level_of(p.id) is not null;
$$;
revoke execute on function public.high_levels_for(text[]) from public;
grant execute on function public.high_levels_for(text[]) to anon, authenticated;

-- My own pick, for the cloud: level and whether it's shared (no row = not picked).
create or replace function public.my_high()
returns table (level smallint, shared boolean)
language sql stable security definer set search_path = '' as $$
  select h.level, h.shared from public.high_levels h
  where h.user_id = auth.uid() and h.set_at > now() - interval '24 hours';
$$;
revoke execute on function public.my_high() from public, anon;
grant execute on function public.my_high() to authenticated;

-- Set, change or clear (null) your level, and whether to share it.
-- share null = keep the current choice. Picking a level starts a fresh 24 hours.
drop function if exists public.set_my_high(smallint);
create or replace function public.set_my_high(new_level smallint, share boolean default null)
returns smallint
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'Not signed in'; end if;
  if new_level is null then
    delete from public.high_levels where user_id = me;
    return null;
  end if;
  if new_level not between 1 and 4 then raise exception 'Pick 1 to 4 joints'; end if;
  insert into public.high_levels (user_id, level, set_at, shared)
  values (me, new_level, now(), coalesce(share, false))
  on conflict (user_id) do update set
    level = excluded.level,
    set_at = case when public.high_levels.level = excluded.level
                   and public.high_levels.set_at > now() - interval '24 hours'
                  then public.high_levels.set_at else now() end,
    shared = coalesce(share, public.high_levels.shared);
  return new_level;
end;
$$;
revoke execute on function public.set_my_high(smallint, boolean) from public, anon;
grant execute on function public.set_my_high(smallint, boolean) to authenticated;

notify pgrst, 'reload schema';
