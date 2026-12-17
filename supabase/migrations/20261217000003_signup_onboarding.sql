-- Milestone 2: sign-up and onboarding.

alter table public.profiles add column onboarded_at timestamptz;
grant select (onboarded_at) on public.profiles to authenticated;

-- Create the profile when someone signs up. The sign-up form sends the
-- username, display name and birthday as user metadata. If the birthday is
-- under 21, the age trigger on profiles refuses it and the sign-up fails.
create function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, username, display_name, birthday)
  values (
    new.id,
    new.raw_user_meta_data ->> 'username',
    new.raw_user_meta_data ->> 'display_name',
    (new.raw_user_meta_data ->> 'birthday')::date
  );
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Lets the sign-up form check a username before submitting.
create function public.username_available(name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select not exists (select 1 from public.profiles p where lower(p.username) = lower(name));
$$;
grant execute on function public.username_available(text) to anon, authenticated;

-- The best 3 terpenes for a set of effects, using the spec's terpene-to-effect map.
-- Terpenes that match more of the effects rank higher; ties go to the terpenes
-- shown on the sign-up picker, then to the order in the spec.
create function public.terpenes_for_effects(effect_ids integer[]) returns table (terpene_id smallint, rank smallint)
language sql stable set search_path = '' as $$
  select s.terpene_id, (row_number() over (order by s.matches desc, s.onboarding desc, s.terpene_id))::smallint
  from (
    select t.id as terpene_id, t.onboarding, count(*) as matches
    from public.terpene_effects te
    join public.terpenes t on t.id = te.terpene_id
    where te.effect_id = any (effect_ids)
    group by t.id, t.onboarding
  ) s
  order by 2
  limit 3;
$$;
grant execute on function public.terpenes_for_effects(integer[]) to anon, authenticated;

-- Saves all onboarding answers in one step. Runs as the signed-in user, so the
-- access rules still apply. Effects are required; everything else can be skipped.
-- If no terpenes are picked, the Terpene Profile is built from the effects.
create function public.save_onboarding(
  terpene_ids integer[],
  effect_ids integer[],
  activity_ids integer[],
  strain_ids bigint[],
  chosen_avatar_id integer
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

  if cardinality(effect_ids) not between 1 and 3 then
    raise exception 'Pick 1 to 3 effects';
  end if;
  if cardinality(terpene_ids) > 3 then raise exception 'Pick up to 3 terpenes'; end if;
  if cardinality(activity_ids) > 5 then raise exception 'Pick up to 5 activities'; end if;
  if cardinality(strain_ids) > 3 then raise exception 'Pick up to 3 strains'; end if;

  delete from public.profile_picks where user_id = uid;

  insert into public.profile_picks (user_id, kind, effect_id, rank)
  select uid, 'effect', e.id, e.ord::smallint
  from unnest(effect_ids) with ordinality as e(id, ord);

  if cardinality(terpene_ids) > 0 then
    insert into public.profile_picks (user_id, kind, terpene_id, rank, source)
    select uid, 'terpene', t.id, t.ord::smallint, 'picked'
    from unnest(terpene_ids) with ordinality as t(id, ord);
  else
    insert into public.profile_picks (user_id, kind, terpene_id, rank, source)
    select uid, 'terpene', f.terpene_id, f.rank, 'from_effects'
    from public.terpenes_for_effects(effect_ids) f;
  end if;

  insert into public.profile_picks (user_id, kind, activity_id, rank)
  select uid, 'activity', a.id, a.ord::smallint
  from unnest(activity_ids) with ordinality as a(id, ord);

  insert into public.profile_picks (user_id, kind, strain_id, rank)
  select uid, 'favorite_strain', s.id, s.ord::smallint
  from unnest(strain_ids) with ordinality as s(id, ord);

  update public.profiles
  set avatar_id = chosen_avatar_id, onboarded_at = coalesce(onboarded_at, now())
  where id = uid;
end;
$$;
grant execute on function public.save_onboarding(integer[], integer[], integer[], bigint[], integer) to authenticated;

-- "Popular This Week" on the favorite strains step: most-logged strains in the
-- last 7 days. Falls back to the spec's examples while there are no logs yet.
create function public.popular_strains(max_count integer default 6)
returns table (id bigint, name text)
language sql stable security definer set search_path = '' as $$
  with logged as (
    select s.id, s.name, count(*) as logs
    from public.strain_logs l
    join public.strains s on s.id = l.strain_id
    where l.logged_on >= current_date - 7
    group by s.id, s.name
  ),
  defaults as (
    select s.id, s.name, 0::bigint as logs, d.ord
    from unnest(array['White Widow', 'Blue Dream', 'Cheetah Piss', 'Alaskan Thunder Fuck', 'Gelato', 'OG Kush'])
      with ordinality as d(name, ord)
    join public.strains s on lower(s.name) = lower(d.name)
  )
  select id, name from (
    select id, name, logs, 0 as ord from logged
    union all
    select id, name, logs, ord from defaults where id not in (select id from logged)
  ) x
  order by logs desc, ord
  limit max_count;
$$;
grant execute on function public.popular_strains(integer) to anon, authenticated;
