-- Terpene Profile overhaul (JT 2026-12-17): the site's purpose is teaching which
-- terpene gives which effect. Adds plain-language facts to every terpene, plus
-- functions for the Terpene Library and each terpene's page.

alter table public.terpenes add column if not exists about text not null default '';
alter table public.terpenes add column if not exists found_in text[] not null default '{}';

update public.terpenes t set about = v.about, found_in = v.found_in
from (values
  ('Myrcene', 'One of the most common terpenes in cannabis. Earthy and musky, it''s the one most often linked to a relaxed, heavy-bodied, couch-friendly feel.', array['Mango', 'Hops', 'Lemongrass', 'Thyme']),
  ('Limonene', 'The bright citrus terpene. Common in strains people describe as upbeat and mood-lifting.', array['Lemon and orange peels', 'Juniper', 'Peppermint']),
  ('Linalool', 'The floral lavender terpene. Often found in strains people reach for to unwind.', array['Lavender', 'Coriander', 'Birch bark']),
  ('Alpha-Pinene', 'The most common terpene in nature, with a sharp pine scent. Often linked to a clear-headed, alert feel.', array['Pine needles', 'Rosemary', 'Basil']),
  ('Beta-Pinene', 'Pinene''s softer, herbal twin. Smells more like fresh garden herbs than pine.', array['Dill', 'Parsley', 'Hops']),
  ('Terpinolene', 'A fresh, floral-woody terpene that shows up most in energetic, sativa-leaning strains.', array['Lilac', 'Apples', 'Nutmeg', 'Tea tree']),
  ('Beta-Caryophyllene', 'The peppery, spicy terpene. It''s unusual because it can also act directly on the body''s CB2 receptors, part of the endocannabinoid system.', array['Black pepper', 'Cloves', 'Cinnamon']),
  ('Humulene', 'An earthy, woody terpene that gives beer its hoppy aroma.', array['Hops', 'Sage', 'Ginseng']),
  ('Ocimene', 'A sweet, fruity-herbal terpene that plants use to fend off pests.', array['Mint', 'Parsley', 'Basil', 'Orchids']),
  ('Bisabolol', 'A gentle, floral terpene best known from chamomile.', array['Chamomile', 'Candeia tree']),
  ('Borneol', 'A minty, camphor-like terpene used for centuries in traditional remedies.', array['Camphor', 'Rosemary', 'Mint']),
  ('Phytol', 'A grassy, floral compound that forms as chlorophyll breaks down.', array['Green tea', 'Leafy greens']),
  ('Eucalyptol', 'A cool, minty terpene that brings a fresh, clearing scent.', array['Eucalyptus', 'Bay leaves', 'Tea tree']),
  ('Sabinene', 'A warm, spicy-woody terpene with a peppery bite.', array['Black pepper', 'Nutmeg', 'Norway spruce', 'Carrot seed']),
  ('Camphene', 'An earthy, damp-woods terpene often found alongside pinene.', array['Fir needles', 'Camphor', 'Nutmeg', 'Cypress']),
  ('Cedrene', 'A dry, woody terpene that smells like a cedar chest.', array['Cedarwood', 'Cypress']),
  ('Delta-3-Carene', 'A sweet, piney-cedar terpene.', array['Rosemary', 'Pine', 'Cedar', 'Bell pepper']),
  ('Elemene', 'A woody, herbal terpene found in many kitchen spices.', array['Ginger', 'Turmeric', 'Celery', 'Mint']),
  ('Fenchol', 'A sweet, herbal terpene close to basil.', array['Basil', 'Fennel']),
  ('Geraniol', 'A sweet, rosy terpene common in perfumes.', array['Roses', 'Geraniums', 'Lemongrass']),
  ('Guaiol', 'A piney, woody terpene that comes from tree resin.', array['Guaiacum wood', 'Cypress pine']),
  ('Nerolidol', 'A sweet, floral-woody terpene with a soft, calming scent.', array['Jasmine', 'Ginger', 'Lemongrass', 'Tea tree']),
  ('Phellandrene', 'A peppery-minty terpene with a hint of citrus.', array['Dill', 'Fennel', 'Eucalyptus', 'Black pepper']),
  ('Pulegone', 'A sharp, minty terpene, like peppermint candy.', array['Pennyroyal', 'Peppermint', 'Catnip']),
  ('Selinene', 'An earthy, spicy terpene found in seeds and roots.', array['Celery seed', 'Pepper']),
  ('Terpineol', 'A gentle, floral terpene with lilac and citrus notes, often found with pinene.', array['Lilac', 'Pine', 'Lime blossom'])
) as v(name, about, found_in)
where t.name = v.name;

-- The Terpene Library: every terpene, what it's known for, how often it shows up,
-- and (for the signed-in person) how it's gone for them.
create or replace function public.terpene_library()
returns table (
  terpene_id smallint,
  name text,
  color text,
  smells text[],
  about text,
  found_in text[],
  known_for text[],
  reports integer,
  in_my_profile boolean,
  my_logs integer,
  my_avg_hearts numeric,
  my_feelings text[]
)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid),
  my_logs as (
    select l.id, l.hearts, lt.terpene_id
    from public.strain_logs l
    join public.log_tags lt on lt.log_id = l.id and lt.kind = 'terpene'
    where l.user_id = (select uid from me)
  ),
  my_feels as (
    select ml.terpene_id, e.name, count(*) as n
    from my_logs ml
    join public.log_tags ft on ft.log_id = ml.id and ft.kind = 'effect'
    join public.effects e on e.id = ft.effect_id
    group by ml.terpene_id, e.name
  )
  select t.id, t.name, t.color, t.smells, t.about, t.found_in,
    coalesce((select array_agg(e.name order by e.id) from public.terpene_effects te join public.effects e on e.id = te.effect_id
              where te.terpene_id = t.id), '{}'),
    (select count(distinct coalesce('log' || o.log_id, concat_ws('|', o.source, o.strain_id, o.brand, o.state, o.tested_on, o.batch)))::integer
       from public.terpene_observations o where o.terpene_id = t.id),
    exists (select 1 from public.profile_terpenes((select uid from me)) pt where pt.terpene_id = t.id),
    (select count(*)::integer from my_logs ml where ml.terpene_id = t.id),
    (select round(avg(ml.hearts), 1) from my_logs ml where ml.terpene_id = t.id and ml.hearts is not null),
    coalesce((select array_agg(f.name order by f.n desc, f.name) from (
       select mf.name, mf.n from my_feels mf where mf.terpene_id = t.id order by mf.n desc, mf.name limit 3) f), '{}')
  from public.terpenes t
  order by t.id;
$$;
revoke execute on function public.terpene_library() from public, anon;
grant execute on function public.terpene_library() to authenticated;

-- Strains most associated with a terpene (share of their reports that list it),
-- with whether the signed-in person has logged it or has it on their To Try list.
create or replace function public.strains_high_in(terpene text, max_results integer default 8)
returns table (strain_id bigint, name text, reports integer, share numeric, logged boolean, on_try_list boolean)
language sql stable security definer set search_path = '' as $$
  with t as (select id from public.terpenes where lower(name) = lower(btrim(terpene))),
  reports as (
    select o.strain_id,
      coalesce('log' || o.log_id, concat_ws('|', o.source, o.strain_id, o.brand, o.state, o.tested_on, o.batch)) as report,
      bool_or(o.terpene_id = (select id from t) and coalesce(o.rank, 1) <= 3) as has_it
    from public.terpene_observations o
    group by 1, 2
  ),
  per_strain as (
    select r.strain_id, count(*) filter (where r.has_it)::integer as hits, count(*)::integer as total
    from reports r group by r.strain_id
  )
  select s.id, s.name, ps.hits, round(ps.hits::numeric / ps.total, 2),
    exists (select 1 from public.strain_logs l where l.user_id = auth.uid() and l.strain_id = s.id),
    exists (select 1 from public.try_list tl where tl.user_id = auth.uid() and tl.strain_id = s.id)
  from per_strain ps
  join public.strains s on s.id = ps.strain_id
  where ps.hits >= 2 and ps.hits::numeric / ps.total >= 0.5
  order by s.popularity desc, ps.hits::numeric / ps.total desc, ps.hits desc, s.name
  limit greatest(1, least(max_results, 24));
$$;
revoke execute on function public.strains_high_in(text, integer) from public, anon;
grant execute on function public.strains_high_in(text, integer) to authenticated;
