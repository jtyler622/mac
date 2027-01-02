-- Indica Mountain is for everyone (JT, 2027-01-01): 420 Joint Points in Points Place, next to Sheila.
-- Works whether or not 20270102000310_mountain_buddy.sql ran before. Safe to run twice; a price changed later stays as it is.

alter table public.shop_items add column if not exists private boolean not null default false;

insert into public.buddies (name, blurb, image_path, price)
values ('Indica Mountain', 'Stands at the side of your page. Tap him and the weather comes out.', '/avatars/buddy-mountain.png', 420)
on conflict (name) do update set blurb = excluded.blurb, image_path = excluded.image_path;
insert into public.shop_items (kind, name, blurb, image_path, price, buddy_id, available, private, phase, sort)
select 'buddy', b.name, b.blurb, b.image_path, b.price, b.id, true, false, null, 96 from public.buddies b where b.name = 'Indica Mountain'
on conflict (kind, name) do update set blurb = excluded.blurb, image_path = excluded.image_path, buddy_id = excluded.buddy_id,
  available = true, private = false, sort = excluded.sort;

notify pgrst, 'reload schema';
