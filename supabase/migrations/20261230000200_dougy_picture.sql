-- Dougy's face and hat as a round profile picture in Points Place (JT, 2026-12-30): a costly one, 420 Joint Points.
-- Needs supabase-m7-points-place.sql, which is already live. Safe to run twice; a price changed later stays as it is.
-- To change the price: Supabase > Table Editor > shop_items > Dougy > price.

-- On a brand-new database, seed.sql adds it after the free ones.
insert into public.avatars (name, image_path, price)
select 'Dougy', '/avatars/premium-dougy.png', 420 where exists (select 1 from public.avatars)
on conflict (name) do update set image_path = excluded.image_path;
insert into public.shop_items (kind, name, blurb, image_path, price, avatar_id, available, phase, sort)
select 'avatar', a.name, 'The wizard himself. A rare one to show off.', a.image_path, a.price, a.id, true, null, 90
from public.avatars a where a.name = 'Dougy'
on conflict (kind, name) do update set image_path = excluded.image_path, avatar_id = excluded.avatar_id;

notify pgrst, 'reload schema';
