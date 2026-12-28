-- Discover clouds show who posted (JT, 2026-12-28): each strain now comes with its newest post
-- (the poster, their avatar, date, notes, smells and feelings), so the cloud can show who
-- posted it and open to the whole post. Everything else in discover_strains is unchanged.
-- Safe to run more than once.
drop function if exists public.discover_strains(text, text, text, integer);
create function public.discover_strains(
  row_kind text default 'popular', search text default null, feeling text default null, max_results integer default 12
) returns table (
  strain_id bigint, name text, users integer, logs integer, terpenes text[], tried boolean, favorite boolean, on_list boolean, latest jsonb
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
    exists (select 1 from public.try_list tl where tl.user_id = auth.uid() and tl.strain_id = r.strain_id),
    (select to_jsonb(c) from public.log_cards c
     where c.log_id = (select p.id from picked p join public.strain_logs l on l.id = p.id
                       where p.strain_id = r.strain_id order by l.logged_on desc, l.id desc limit 1))
  from ranked r join public.strains s on s.id = r.strain_id
  order by r.users desc, r.logs desc, s.name
  limit greatest(1, least(coalesce(max_results, 12), 30));
$$;
revoke execute on function public.discover_strains(text, text, text, integer) from public;
grant execute on function public.discover_strains(text, text, text, integer) to anon, authenticated;

notify pgrst, 'reload schema';
