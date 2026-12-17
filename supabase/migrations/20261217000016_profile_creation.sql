-- Profile creation rework (JT's wireframes, 2026-12-17).
-- New sign-up flow: favorite strains -> avatar + terpenes -> buddy -> invite -> all set.
-- Feelings and activities are no longer asked at sign-up; they live under
-- "Redo your picks" in Settings. Buddies are avatar-style picks (no animation yet).

-- Buddies: little companions users pick. Art comes later; until rows exist the
-- buddy step is skipped automatically.
create table if not exists public.buddies (
  id smallint generated always as identity primary key,
  name text not null unique,
  blurb text not null default '',
  image_path text not null
);
alter table public.buddies enable row level security;
drop policy if exists "Anyone can read buddies" on public.buddies;
create policy "Anyone can read buddies" on public.buddies for select to anon, authenticated using (true);
grant select on public.buddies to anon, authenticated;

alter table public.profiles add column if not exists buddy_id smallint references public.buddies (id) on delete set null;
grant select (buddy_id) on public.profiles to authenticated;

-- Top 3 terpenes across some strains, from the back-end terpene log
-- (journal entries + lab results). The log itself stays private.
create or replace function public.terpenes_for_strains(strain_ids bigint[])
returns table (terpene_id integer, rank smallint)
language sql stable security definer set search_path = '' as $$
  select s.terpene_id, (row_number() over (order by s.score desc, s.terpene_id))::smallint
  from (
    select o.terpene_id::integer as terpene_id, sum(1.0 / coalesce(o.rank, 6)) as score
    from public.terpene_observations o
    where o.strain_id = any (coalesce(strain_ids, '{}'))
    group by o.terpene_id
    order by score desc, terpene_id
    limit 3
  ) s;
$$;
revoke execute on function public.terpenes_for_strains(bigint[]) from public, anon;
grant execute on function public.terpenes_for_strains(bigint[]) to authenticated;

-- Saves onboarding answers. Everything is skippable now.
-- keep_other_picks = true (first-run flow) leaves feelings and activities as
-- they are, since that flow doesn't ask for them.
-- If no terpenes are picked, the Terpene Profile is built from the favorite
-- strains' known terpenes, then from feelings.
drop function if exists public.save_onboarding(integer[], integer[], integer[], bigint[], integer);
drop function if exists public.save_onboarding(integer[], integer[], integer[], bigint[], integer, integer, boolean);
create function public.save_onboarding(
  terpene_ids integer[],
  effect_ids integer[],
  activity_ids integer[],
  strain_ids bigint[],
  chosen_avatar_id integer,
  chosen_buddy_id integer default null,
  keep_other_picks boolean default false
) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  terpene_ids := coalesce(terpene_ids, '{}');
  effect_ids := coalesce(effect_ids, '{}');
  activity_ids := coalesce(activity_ids, '{}');
  strain_ids := coalesce(strain_ids, '{}');

  if cardinality(terpene_ids) > 3 then raise exception 'Pick up to 3 terpenes'; end if;
  if cardinality(effect_ids) > 3 then raise exception 'Pick up to 3 feelings'; end if;
  if cardinality(activity_ids) > 6 then raise exception 'Pick up to 6 activities'; end if;
  if cardinality(strain_ids) > 3 then raise exception 'Pick up to 3 strains'; end if;

  if keep_other_picks then
    select coalesce(array_agg(effect_id order by rank), '{}') into effect_ids
    from public.profile_picks where user_id = uid and kind = 'effect';
    delete from public.profile_picks where user_id = uid and kind in ('terpene', 'favorite_strain');
  else
    delete from public.profile_picks where user_id = uid;

    insert into public.profile_picks (user_id, kind, effect_id, rank)
    select uid, 'effect', e.id, e.ord::smallint
    from unnest(effect_ids) with ordinality as e(id, ord);

    insert into public.profile_picks (user_id, kind, activity_id, rank)
    select uid, 'activity', a.id, a.ord::smallint
    from unnest(activity_ids) with ordinality as a(id, ord);
  end if;

  insert into public.profile_picks (user_id, kind, strain_id, rank)
  select uid, 'favorite_strain', s.id, s.ord::smallint
  from unnest(strain_ids) with ordinality as s(id, ord);

  if cardinality(terpene_ids) > 0 then
    insert into public.profile_picks (user_id, kind, terpene_id, rank, source)
    select uid, 'terpene', t.id, t.ord::smallint, 'picked'
    from unnest(terpene_ids) with ordinality as t(id, ord);
  elsif exists (select 1 from public.terpenes_for_strains(strain_ids)) then
    insert into public.profile_picks (user_id, kind, terpene_id, rank, source)
    select uid, 'terpene', f.terpene_id, f.rank, 'from_logs'
    from public.terpenes_for_strains(strain_ids) f;
  elsif cardinality(effect_ids) > 0 then
    insert into public.profile_picks (user_id, kind, terpene_id, rank, source)
    select uid, 'terpene', f.terpene_id, f.rank, 'from_effects'
    from public.terpenes_for_effects(effect_ids) f;
  end if;

  update public.profiles
  set avatar_id = chosen_avatar_id,
      buddy_id = chosen_buddy_id,
      onboarded_at = coalesce(onboarded_at, now())
  where id = uid;
end;
$$;
revoke execute on function public.save_onboarding(integer[], integer[], integer[], bigint[], integer, integer, boolean) from public, anon;
grant execute on function public.save_onboarding(integer[], integer[], integer[], bigint[], integer, integer, boolean) to authenticated;
