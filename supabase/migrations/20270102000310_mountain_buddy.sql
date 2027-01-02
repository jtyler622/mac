-- Indica Mountain as a buddy, for the site owner's account only for now (JT, 2027-01-01).
-- He goes to the oldest admin account, which finds the right person without naming anyone in a public repository.
-- Nobody else can see him in Points Place, swap points for him or pick him. Safe to run twice.
-- To open him up to everyone later:
--   update public.shop_items set private = false, available = true where kind = 'buddy' and name = 'Indica Mountain';

-- A private item is only visible to the people who have it, and is never for sale, whatever else sets it to available
-- (the seed does that for every buddy with a price).
alter table public.shop_items add column if not exists private boolean not null default false;
drop policy if exists "Signed-in users can see the shop" on public.shop_items;
create policy "Signed-in users can see the shop" on public.shop_items for select to authenticated using (
  not private
  or exists (select 1 from public.point_purchases pp where pp.item_id = shop_items.id and pp.user_id = (select auth.uid()))
);
create or replace function public.keep_private_items_off_sale() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.private then new.available := false; end if;
  return new;
end;
$$;
drop trigger if exists keep_private_items_off_sale on public.shop_items;
create trigger keep_private_items_off_sale before insert or update on public.shop_items
  for each row execute function public.keep_private_items_off_sale();

insert into public.buddies (name, blurb, image_path, price)
values ('Indica Mountain', 'Stands at the side of your page. Tap him and the weather comes out.', '/avatars/buddy-mountain.png', 420)
on conflict (name) do update set blurb = excluded.blurb, image_path = excluded.image_path;
insert into public.shop_items (kind, name, blurb, image_path, price, buddy_id, available, private, phase, sort)
select 'buddy', b.name, b.blurb, b.image_path, b.price, b.id, false, true, null, 96 from public.buddies b where b.name = 'Indica Mountain'
on conflict (kind, name) do update set blurb = excluded.blurb, image_path = excluded.image_path, buddy_id = excluded.buddy_id;

-- Give him to the oldest admin for 0 points, and put him on their page the first time this runs.
with given as (
  insert into public.point_purchases (user_id, item_id, price)
  select p.id, i.id, 0
  from (select id from public.profiles where role = 'admin' order by created_at, id limit 1) p,
       (select id from public.shop_items where kind = 'buddy' and name = 'Indica Mountain') i
  on conflict (user_id, item_id) do nothing
  returning user_id
)
update public.profiles set buddy_id = (select id from public.buddies where name = 'Indica Mountain')
where id in (select user_id from given);

notify pgrst, 'reload schema';

-- Who has him now. This should show one row, with your own username.
select p.username as "has Indica Mountain" from public.point_purchases pp
join public.shop_items i on i.id = pp.item_id and i.kind = 'buddy' and i.name = 'Indica Mountain'
join public.profiles p on p.id = pp.user_id;
