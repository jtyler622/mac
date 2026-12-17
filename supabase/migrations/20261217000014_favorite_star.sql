-- Favorite a strain with a star (profile, journal, Log a strain). Up to 3 starred favorites.
-- Starred favorites now come first on the profile, then ones earned from repeated 5-heart logs.

create function public.toggle_favorite_strain(strain bigint)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  n integer;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  if exists (select 1 from public.profile_picks where user_id = uid and kind = 'favorite_strain' and strain_id = strain) then
    delete from public.profile_picks where user_id = uid and kind = 'favorite_strain' and strain_id = strain;
    -- Close the gap so ranks stay 1, 2, 3.
    with kept as (
      delete from public.profile_picks where user_id = uid and kind = 'favorite_strain'
      returning strain_id, rank, source
    )
    insert into public.profile_picks (user_id, kind, strain_id, rank, source)
    select uid, 'favorite_strain', k.strain_id, row_number() over (order by k.rank)::smallint, k.source from kept k;
    return 'removed';
  end if;
  select count(*) into n from public.profile_picks where user_id = uid and kind = 'favorite_strain';
  if n >= 3 then
    return 'full';
  end if;
  insert into public.profile_picks (user_id, kind, strain_id, rank, source)
  values (uid, 'favorite_strain', strain, n + 1, 'picked');
  return 'added';
end;
$$;
revoke execute on function public.toggle_favorite_strain(bigint) from public, anon;
grant execute on function public.toggle_favorite_strain(bigint) to authenticated;

create function public.my_favorite_strain_ids()
returns bigint[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(pp.strain_id order by pp.rank), '{}')
  from public.profile_picks pp where pp.user_id = auth.uid() and pp.kind = 'favorite_strain';
$$;
grant execute on function public.my_favorite_strain_ids() to authenticated;

create or replace function public.profile_favorite_strains(profile_id uuid)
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
       and l.strain_id not in (select pp.strain_id from public.profile_picks pp
                               where pp.user_id = profile_id and pp.kind = 'favorite_strain')
  ),
  picked as (
    select pp.strain_id, pp.rank
    from public.profile_picks pp
    where pp.user_id = profile_id and pp.kind = 'favorite_strain'
  ),
  chosen as (
    select c.strain_id, c.source, c.n,
      row_number() over (order by c.grp, c.n desc, c.last_on desc nulls last, c.picked_rank)::smallint as rank
    from (
      select e.strain_id, 'earned' as source, e.n, 1 as grp, e.last_on, null::smallint as picked_rank from earned e
      union all
      select p.strain_id, 'picked', 0, 0, null, p.rank from picked p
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
