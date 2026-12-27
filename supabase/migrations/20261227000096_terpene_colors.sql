-- Terpene colors (JT, 2026-12-27): Myrcene, Caryophyllene, Ocimene and Terpinolene match
-- Leafly's, and Phellandrene takes the light blue. Safe to run more than once.
update public.terpenes t set color = v.color
from (values
  ('Myrcene', 'dark blue'),
  ('Beta-Caryophyllene', 'fuchsia'),
  ('Ocimene', 'bright red'),
  ('Terpinolene', 'orange'),
  ('Phellandrene', 'light blue')
) as v(name, color)
where t.name = v.name;
