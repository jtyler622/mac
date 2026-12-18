-- Terpene effects checked against research (JT, 2026-12-18).
-- Pulls the effects research disputes (keeps Bisabolol -> Aroused, JT's call)
-- and backfills so each changed terpene keeps 3 effects. Safe to run more than once.

update public.terpenes set effect_words = v.words
from (values
  ('Alpha-Pinene', 'Creativity, Focused, Clarity'),
  ('Terpinolene', 'Uplifting, Focused, Happy'),
  ('Humulene', 'Grounding, Focused, Relief'),
  ('Delta-3-Carene', 'Grounding, Relaxing, Sleepy')
) as v(name, words)
where public.terpenes.name = v.name;

update public.terpenes set about = 'The most common terpene in nature, with a sharp pine scent. Often linked to a clear-headed, focused feel.' where name = 'Alpha-Pinene';
update public.terpenes set about = 'A fresh, floral-woody terpene that shows up most in sativa-leaning strains.' where name = 'Terpinolene';

delete from public.terpene_effects te
using public.terpenes t, public.effects e
where te.terpene_id = t.id and te.effect_id = e.id
  and (t.name, e.name) in (
    ('Alpha-Pinene', 'Alert'),
    ('Terpinolene', 'Energetic'),
    ('Humulene', 'Anti-Appetite'),
    ('Delta-3-Carene', 'Focused'));

insert into public.terpene_effects (terpene_id, effect_id)
select t.id, e.id from (values
  ('Alpha-Pinene', 'Focused'),
  ('Alpha-Pinene', 'Clarity'),
  ('Terpinolene', 'Happy'),
  ('Humulene', 'Relief'),
  ('Delta-3-Carene', 'Relax'),
  ('Delta-3-Carene', 'Sleepy')
) as v(terpene, effect)
join public.terpenes t on t.name = v.terpene
join public.effects e on e.name = v.effect
on conflict do nothing;

-- Pulegone comes off the list (JT, 2026-12-18): the FDA delisted it as a food
-- flavoring in 2018 (cancer in rats at high doses). Its effect links, picks and
-- log tags go with it.
delete from public.terpenes where name = 'Pulegone';
