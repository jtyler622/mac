-- Brand guess (JT 2026-12-17): when someone logs a strain without a brand, suggest
-- the brands it most likely came from, using the back-end terpene log (every
-- journal entry + lab results) and the shop they picked.
--   strong: this strain was logged from that brand at this same shop
--   medium: this strain is made by that brand (logs or lab tests anywhere)
--   weak:   that brand is sold at this shop (any strain)
create or replace function public.suggest_brands(strain bigint, shop_name text default null)
returns table (brand text, score integer, basis text)
language sql stable security definer set search_path = '' as $$
  with shop as (
    select d.id from public.dispensaries d
    where shop_name is not null and lower(d.name) = lower(btrim(shop_name))
  ),
  seen as (
    -- One "report" per journal entry or lab product (a lab product has a row per terpene).
    select btrim(o.brand) as brand, o.strain_id, o.dispensary_id,
      coalesce('log' || o.log_id, concat_ws('|', o.source, o.strain_id, o.state, o.tested_on, o.batch, o.dispensary_id)) as report
    from public.terpene_observations o
    where nullif(btrim(o.brand), '') is not null
      and (o.strain_id = strain or o.dispensary_id in (select id from shop))
  ),
  scored as (
    select lower(s.brand) as key, min(s.brand) as brand,
      (20 * count(distinct s.report) filter (where s.strain_id = strain and s.dispensary_id in (select id from shop))
       + 2 * least(count(distinct s.report) filter (where s.strain_id = strain), 8)
       + least(count(distinct s.report) filter (where s.dispensary_id in (select id from shop)), 5))::integer as score,
      bool_or(s.strain_id = strain and s.dispensary_id in (select id from shop)) as here,
      bool_or(s.strain_id = strain) as makes_it
    from seen s
    group by lower(s.brand)
  )
  select sc.brand, sc.score,
    case when sc.here then 'logged here before'
         when sc.makes_it then 'makes this strain'
         else 'sold at this shop' end
  from scored sc
  where sc.score > 0
  order by sc.score desc, sc.brand
  limit 3;
$$;
revoke execute on function public.suggest_brands(bigint, text) from public, anon;
grant execute on function public.suggest_brands(bigint, text) to authenticated;
