-- Research-backed effects JT approved (2026-12-19): Anti-Anxiety on Limonene
-- (Johns Hopkins 2024 human trial) and Anti-Pain on Linalool, Humulene and
-- Geraniol (LaVigne et al. 2021). Safe to run more than once.

update public.terpenes set effect_words = v.words
from (values
  ('Limonene', 'Euphoric, Energetic, Uplifted, Happy, Anti-anxiety'),
  ('Linalool', 'Relaxing, Calming, Anti-pain'),
  ('Humulene', 'Grounding, Focused, Relief, Anti-pain'),
  ('Geraniol', 'Uplifting, Calming, Anti-pain')
) as v(name, words)
where public.terpenes.name = v.name;

insert into public.terpene_effects (terpene_id, effect_id)
select t.id, e.id from (values
  ('Limonene', 'Anti-Anxiety'),
  ('Linalool', 'Anti-Pain'),
  ('Humulene', 'Anti-Pain'),
  ('Geraniol', 'Anti-Pain')
) as v(terpene, effect)
join public.terpenes t on t.name = v.terpene
join public.effects e on e.name = v.effect
on conflict do nothing;
