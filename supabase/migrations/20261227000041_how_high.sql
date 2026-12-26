-- "How High Are You?" (420 Hub doc, JT 2026-12-26): a small cloud on the page people
-- land on after signing in. Four joints: 1 High Chilling, 2 Stoned, 3 I'm Clapped,
-- 4 Out of Orbit. Optional, changeable any time, and it clears itself 24 hours after
-- it was set. The level shows next to the person's username (feed cards, posts).
create table if not exists public.high_levels (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  level smallint not null check (level between 1 and 4),
  set_at timestamptz not null default now()
);
-- Read and written only through the functions below.
alter table public.high_levels enable row level security;

-- Someone's level right now, or null (not set, or older than 24 hours).
-- Use this anywhere a username is shown: public.high_level_of(user_id).
create or replace function public.high_level_of(uid uuid)
returns smallint
language sql stable security definer set search_path = '' as $$
  select h.level from public.high_levels h
  where h.user_id = uid and h.set_at > now() - interval '24 hours';
$$;
revoke execute on function public.high_level_of(uuid) from public;
grant execute on function public.high_level_of(uuid) to anon, authenticated;

-- Set, change or clear (null) your own level. Setting it starts a fresh 24 hours.
create or replace function public.set_my_high(new_level smallint)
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
  insert into public.high_levels (user_id, level, set_at) values (me, new_level, now())
  on conflict (user_id) do update set level = excluded.level, set_at = excluded.set_at;
  return new_level;
end;
$$;
revoke execute on function public.set_my_high(smallint) from public, anon;
grant execute on function public.set_my_high(smallint) to authenticated;

-- Feed cards carry the poster's level (same view, one column added at the end).
create or replace view public.log_cards with (security_invoker = true) as
select
  l.id as log_id,
  l.user_id,
  p.username,
  p.display_name,
  a.image_path as avatar_path,
  s.id as strain_id,
  s.name as strain_name,
  l.logged_on,
  l.created_at,
  l.type,
  l.brand,
  l.dispensary_name,
  l.dispensary_city,
  l.dispensary_state,
  l.hearts,
  l.notes,
  l.smells,
  coalesce((select array_agg(lt.terpene_id::integer order by lt.terpene_id) from public.log_tags lt
            where lt.log_id = l.id and lt.kind = 'terpene'), '{}') as terpene_ids,
  coalesce((select array_agg(t.name order by t.id) from public.log_tags lt join public.terpenes t on t.id = lt.terpene_id
            where lt.log_id = l.id and lt.kind = 'terpene'), '{}') as terpenes,
  coalesce((select array_agg(e.name order by e.id) from public.log_tags lt join public.effects e on e.id = lt.effect_id
            where lt.log_id = l.id and lt.kind = 'effect'), '{}') as effects,
  coalesce((select array_agg(x.name order by x.id) from public.log_tags lt join public.activities x on x.id = lt.activity_id
            where lt.log_id = l.id and lt.kind = 'activity'), '{}') as activities,
  (select count(*)::integer from public.joint_points jp where jp.log_id = l.id) as joint_points,
  exists (select 1 from public.joint_points jp where jp.log_id = l.id and jp.giver_id = (select auth.uid())) as given_by_me,
  coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'color', t.color, 'percent', lt.percent)
                             order by lt.percent desc nulls last, lt.id)
            from public.log_tags lt join public.terpenes t on t.id = lt.terpene_id
            where lt.log_id = l.id and lt.kind = 'terpene'), '[]'::jsonb) as terpene_details,
  l.logged_when,
  public.high_level_of(l.user_id) as high_level
from public.strain_logs l
join public.profiles p on p.id = l.user_id
join public.strains s on s.id = l.strain_id
left join public.avatars a on a.id = p.avatar_id;
grant select on public.log_cards to authenticated;
