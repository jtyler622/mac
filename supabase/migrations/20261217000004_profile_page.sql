-- Milestone 3: the Profile page.

-- The Terpene Profile shown on a profile: the 3 terpenes that fit the user best.
-- It starts with the terpenes picked at sign-up. A terpene tagged on 2 or more of
-- the user's 5-heart logs is "learned" and rises to the top, most-logged first.
create function public.profile_terpenes(profile_id uuid)
returns table (
  terpene_id smallint,
  name text,
  color text,
  effects text[],
  five_heart_logs integer,
  source text,
  rank smallint
)
language sql stable set search_path = '' as $$
  with picked as (
    select pp.terpene_id, pp.rank
    from public.profile_picks pp
    where pp.user_id = profile_id and pp.kind = 'terpene'
  ),
  learned as (
    select lt.terpene_id, count(*)::integer as n
    from public.strain_logs l
    join public.log_tags lt on lt.log_id = l.id and lt.kind = 'terpene'
    where l.user_id = profile_id and l.hearts = 5
    group by lt.terpene_id
    having count(*) >= 2
  ),
  ranked as (
    select
      coalesce(l.terpene_id, p.terpene_id) as terpene_id,
      coalesce(l.n, 0) as n,
      p.rank as picked_rank
    from picked p
    full join learned l on l.terpene_id = p.terpene_id
  )
  select
    t.id,
    t.name,
    t.color,
    coalesce(
      (select array_agg(e.name order by e.id)
       from public.terpene_effects te join public.effects e on e.id = te.effect_id
       where te.terpene_id = t.id),
      '{}'
    ),
    r.n,
    case when r.n >= 2 then 'learned' else 'picked' end,
    (row_number() over (order by r.n desc, r.picked_rank nulls last, t.id))::smallint
  from ranked r
  join public.terpenes t on t.id = r.terpene_id
  order by 7
  limit 3;
$$;
grant execute on function public.profile_terpenes(uuid) to authenticated;

-- Favorite strains shown on a profile, up to 3. A strain logged 2 or more times
-- with 5 hearts is "earned", most-logged first. Until there are 3 of those, the
-- favorites picked at sign-up fill the rest. Each comes with the user's latest
-- log of that strain, if there is one.
create function public.profile_favorite_strains(profile_id uuid)
returns table (
  strain_id bigint,
  name text,
  source text,
  five_heart_logs integer,
  log_id bigint,
  logged_on date,
  type public.strain_type,
  brand text,
  notes text,
  hearts smallint,
  terpenes text[],
  rank smallint
)
language sql stable set search_path = '' as $$
  with earned as (
    select l.strain_id, count(*)::integer as n, max(l.logged_on) as last_on
    from public.strain_logs l
    where l.user_id = profile_id and l.hearts = 5
    group by l.strain_id
    having count(*) >= 2
  ),
  picked as (
    select pp.strain_id, pp.rank
    from public.profile_picks pp
    where pp.user_id = profile_id and pp.kind = 'favorite_strain'
      and pp.strain_id not in (select e.strain_id from earned e)
  ),
  chosen as (
    select c.strain_id, c.source, c.n,
      row_number() over (order by c.grp, c.n desc, c.last_on desc nulls last, c.picked_rank)::smallint as rank
    from (
      select e.strain_id, 'earned' as source, e.n, 0 as grp, e.last_on, null::smallint as picked_rank from earned e
      union all
      select p.strain_id, 'picked', 0, 1, null, p.rank from picked p
    ) c
  )
  select
    s.id,
    s.name,
    c.source,
    c.n,
    latest.id,
    latest.logged_on,
    latest.type,
    latest.brand,
    latest.notes,
    latest.hearts,
    coalesce(
      (select array_agg(t.name order by t.id)
       from public.log_tags lt join public.terpenes t on t.id = lt.terpene_id
       where lt.log_id = latest.id and lt.kind = 'terpene'),
      '{}'
    ),
    c.rank
  from chosen c
  join public.strains s on s.id = c.strain_id
  left join lateral (
    select l.*
    from public.strain_logs l
    where l.user_id = profile_id and l.strain_id = c.strain_id
    order by l.logged_on desc, l.id desc
    limit 1
  ) latest on true
  where c.rank <= 3
  order by c.rank;
$$;
grant execute on function public.profile_favorite_strains(uuid) to authenticated;
