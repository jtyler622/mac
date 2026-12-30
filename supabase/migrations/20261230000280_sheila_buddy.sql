-- Sheila the turtle as a buddy in Points Place (JT, 2026-12-30): members swap 420 Joint Points for her, then choose
-- whether she or Dougy is on their page. Dougy stays free. Needs supabase-m7-points-place.sql, which is already live.
-- Safe to run twice; a price changed later stays as it is.
-- To change the price: Supabase > Table Editor > shop_items > Sheila (kind: buddy) > price.

insert into public.buddies (name, blurb, image_path, price)
values ('Sheila', 'Dives into your page and swims around in it. Comes up for a smoke.', '/avatars/premium-sheila.png', 420)
on conflict (name) do update set blurb = excluded.blurb, image_path = excluded.image_path;
insert into public.shop_items (kind, name, blurb, image_path, price, buddy_id, available, phase, sort)
select 'buddy', b.name, b.blurb, b.image_path, b.price, b.id, true, null, 95 from public.buddies b where b.name = 'Sheila'
on conflict (kind, name) do update set blurb = excluded.blurb, image_path = excluded.image_path, buddy_id = excluded.buddy_id;

-- Who is on your page: a buddy you own, or null for Dougy. Returns 'ok' or 'locked'.
create or replace function public.set_buddy(buddy smallint)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if buddy is not null and (not exists (select 1 from public.buddies b where b.id = set_buddy.buddy) or not public.owns_look(uid, null, buddy)) then
    return 'locked';
  end if;
  update public.profiles set buddy_id = set_buddy.buddy where id = uid;
  return 'ok';
end;
$$;
revoke execute on function public.set_buddy(smallint) from public, anon;
grant execute on function public.set_buddy(smallint) to authenticated;

notify pgrst, 'reload schema';
