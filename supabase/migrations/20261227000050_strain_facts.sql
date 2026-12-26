-- My List to Try as clouds: the usual terpenes and feelings for a set of strains.
-- Safe to run more than once.
-- Terpenes come from the terpene log (lab tests and journal entries), in totals only,
-- so nobody sees whose entry a terpene came from. Feelings come from those terpenes.
create or replace function public.strain_facts(strain_ids bigint[])
returns table (strain_id bigint, terpenes jsonb, effects text[])
language sql stable security definer set search_path = '' as $$
  with scored as (
    select o.strain_id, o.terpene_id,
           row_number() over (
             partition by o.strain_id
             order by sum(1.0 / coalesce(o.rank, 6)) desc, o.terpene_id
           ) as place
    from public.terpene_observations o
    where o.strain_id = any (coalesce(strain_ids, '{}'))
    group by o.strain_id, o.terpene_id
  ),
  top as (
    select s.strain_id, s.place, t.id, t.name, t.color
    from scored s join public.terpenes t on t.id = s.terpene_id
    where s.place <= 3
  ),
  feelings as (
    select f.strain_id, f.name, row_number() over (partition by f.strain_id order by f.place, f.name) as nth
    from (
      select top.strain_id, e.name, min(top.place) as place
      from top
      join public.terpene_effects te on te.terpene_id = top.id
      join public.effects e on e.id = te.effect_id
      group by top.strain_id, e.name
    ) f
  )
  select top.strain_id,
         jsonb_agg(jsonb_build_object('name', top.name, 'color', top.color) order by top.place),
         coalesce((select array_agg(f.name order by f.nth) from feelings f where f.strain_id = top.strain_id and f.nth <= 6), '{}')
  from top
  group by top.strain_id;
$$;
revoke execute on function public.strain_facts(bigint[]) from public, anon;
grant execute on function public.strain_facts(bigint[]) to authenticated;
notify pgrst, 'reload schema';
