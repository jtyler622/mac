-- Discover (JT's 2026-12-18 sketch, placed per JT 2026-12-26): a section of the Feed below
-- friends' posts with rows of strains: Popular Strains, by feeling (Effects), My Circle,
-- and Popular Stats. Each strain row has its own search. Each strain shows the viewer's
-- heart: not tried, tried, or favorite, and whether it's on their List To Try.

-- row_kind: 'popular' (most people logging it lately), 'feeling' (logs that picked that
-- feeling), 'circle' (what my friends logged). A search looks back further than a month.
create or replace function public.discover_strains(
  row_kind text default 'popular', search text default null, feeling text default null, max_results integer default 12
) returns table (
  strain_id bigint, name text, users integer, logs integer, terpenes text[], tried boolean, favorite boolean, on_list boolean
)
language sql stable security definer set search_path = '' as $$
  with friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
    from public.friendships f
    where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
  ),
  q as (select nullif(btrim(left(coalesce(search, ''), 60)), '') as text),
  picked as (
    select l.id, l.user_id, l.strain_id
    from public.strain_logs l, q
    where l.logged_on >= current_date - case when q.text is null then 30 else 365 end
      and (row_kind <> 'circle' or l.user_id in (select id from friends))
      and (row_kind <> 'feeling' or exists (
            select 1 from public.log_tags t join public.effects e on e.id = t.effect_id
            where t.log_id = l.id and t.kind = 'effect' and lower(e.name) = lower(feeling)))
      and (row_kind in ('popular', 'circle') or (row_kind = 'feeling' and feeling is not null))
  ),
  ranked as (
    select p.strain_id, count(distinct p.user_id)::integer as users, count(*)::integer as logs
    from picked p join public.strains s on s.id = p.strain_id, q
    where q.text is null or s.name ilike '%' || replace(replace(q.text, '%', ''), '_', '') || '%'
    group by p.strain_id
  )
  select r.strain_id, s.name, r.users, r.logs,
    array(
      select tp.name from public.log_tags t
      join public.strain_logs l on l.id = t.log_id
      join public.terpenes tp on tp.id = t.terpene_id
      where l.strain_id = r.strain_id and t.kind = 'terpene'
      group by tp.name order by count(*) desc, tp.name limit 3),
    exists (select 1 from public.strain_logs m where m.user_id = auth.uid() and m.strain_id = r.strain_id),
    exists (select 1 from public.profile_picks pp where pp.user_id = auth.uid() and pp.kind = 'favorite_strain' and pp.strain_id = r.strain_id),
    exists (select 1 from public.try_list tl where tl.user_id = auth.uid() and tl.strain_id = r.strain_id)
  from ranked r join public.strains s on s.id = r.strain_id
  order by r.users desc, r.logs desc, s.name
  limit greatest(1, least(coalesce(max_results, 12), 30));
$$;
revoke execute on function public.discover_strains(text, text, text, integer) from public;
grant execute on function public.discover_strains(text, text, text, integer) to anon, authenticated;

-- Feelings people picked most this month, for the Effects row's chips.
create or replace function public.discover_feelings(max_results integer default 10)
returns table (name text, logs integer)
language sql stable security definer set search_path = '' as $$
  select e.name, count(*)::integer
  from public.log_tags t
  join public.effects e on e.id = t.effect_id
  join public.strain_logs l on l.id = t.log_id
  where t.kind = 'effect' and l.logged_on >= current_date - 30
  group by e.name
  order by count(*) desc, e.name
  limit greatest(1, least(coalesce(max_results, 10), 20));
$$;
revoke execute on function public.discover_feelings(integer) from public;
grant execute on function public.discover_feelings(integer) to anon, authenticated;

-- Popular Stats: this week's top terpene, feeling, type, shop, and how many logs.
create or replace function public.discover_stats()
returns table (label text, value text, detail text)
language sql stable security definer set search_path = '' as $$
  with week as (select * from public.strain_logs where logged_on >= current_date - 6)
  select * from (
    select 'Logs this week'::text, count(*)::text, (count(distinct user_id)::text || ' people')::text from week
    union all
    (select 'Top terpene', tp.name, count(*)::text || ' logs'
     from public.log_tags t join week w on w.id = t.log_id join public.terpenes tp on tp.id = t.terpene_id
     where t.kind = 'terpene' group by tp.name order by count(*) desc, tp.name limit 1)
    union all
    (select 'Top feeling', e.name, count(*)::text || ' logs'
     from public.log_tags t join week w on w.id = t.log_id join public.effects e on e.id = t.effect_id
     where t.kind = 'effect' group by e.name order by count(*) desc, e.name limit 1)
    union all
    (select 'Most logged type', initcap(w.type::text), count(*)::text || ' logs'
     from week w where w.type is not null group by w.type order by count(*) desc limit 1)
    union all
    (select 'Top shop', w.dispensary_name, concat_ws(', ', max(w.dispensary_city), max(w.dispensary_state))
     from week w where w.dispensary_name is not null group by w.dispensary_name order by count(*) desc, w.dispensary_name limit 1)
  ) s;
$$;
revoke execute on function public.discover_stats() from public;
grant execute on function public.discover_stats() to anon, authenticated;

notify pgrst, 'reload schema';
