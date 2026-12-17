-- Strain search puts the well-known strains first (Wedding Cake before "Wedding Cake Auto").
-- popularity = how many brands sell the strain (from lab tests), plus a boost for the classics.
-- The seed fills it in; journal entries on Let's Sesh count too.
alter table public.strains add column popularity integer not null default 0;

create function public.search_strains(query text, max_results integer default 8)
returns table (id bigint, name text)
language sql stable security definer set search_path = '' as $$
  with q as (
    select lower(regexp_replace(btrim(coalesce(query, '')), '\s+', ' ', 'g')) as t
  ),
  hits as (
    select s.id, s.name, s.popularity,
      case
        when lower(s.name) = q.t then 0
        when lower(s.name) like q.t || '%' then 1
        when lower(s.name) like '% ' || q.t || '%' then 2
        else 3
      end as match_rank
    from public.strains s, q
    where char_length(q.t) >= 2
      and lower(s.name) like '%' || replace(replace(replace(q.t, '\', '\\'), '%', '\%'), '_', '\_') || '%'
  )
  select h.id, h.name
  from hits h
  left join lateral (select count(*) as logs from public.strain_logs l where l.strain_id = h.id) c on true
  order by h.match_rank, (h.popularity + 3 * c.logs) desc, char_length(h.name), h.name
  limit least(greatest(coalesce(max_results, 8), 1), 50);
$$;
grant execute on function public.search_strains(text, integer) to authenticated;
