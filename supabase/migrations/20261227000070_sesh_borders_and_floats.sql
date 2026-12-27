-- Sesh Rooms edits (JT, 2026-12-27):
-- 1. A comment floats to the top of the live screen at 2 👍 (only 1 in a 2-person room, since you
--    can't 👍 your own comment).
-- 2. Sesh Room borders: thin colored or patterned frames around your own video box, bought in
--    Points Place for Joint Points. No border by default. Brand borders (ads) come later.

create or replace function public.toggle_comment_like(comment bigint)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c public.room_comments;
  n integer;
  people integer;
  needed integer;
begin
  select * into c from public.room_comments where id = comment;
  if not found or public.room_join_check(c.room_id) not in ('host', 'cohost', 'guest', 'guest_locked') then
    raise exception 'You can''t react in this room right now';
  end if;
  if c.user_id = uid then raise exception 'You can''t 👍 your own comment'; end if;
  if exists (select 1 from public.room_comment_likes where comment_id = comment and user_id = uid) then
    delete from public.room_comment_likes where comment_id = comment and user_id = uid;
  else
    insert into public.room_comment_likes (comment_id, room_id, user_id) values (comment, c.room_id, uid);
  end if;
  select count(*) into n from public.room_comment_likes where comment_id = comment;
  select on_camera + watching into people from public.sesh_rooms where id = c.room_id;
  needed := least(2, greatest(1, coalesce(people, 3) - 1));
  update public.room_comments
  set likes = n, floated_at = case when n >= needed then coalesce(floated_at, now()) else floated_at end
  where id = comment;
  return n;
end;
$$;
revoke execute on function public.toggle_comment_like(bigint) from public, anon;
grant execute on function public.toggle_comment_like(bigint) to authenticated;

-- Borders ------------------------------------------------------------------------------
alter table public.shop_items drop constraint if exists shop_items_kind_check;
alter table public.shop_items add constraint shop_items_kind_check
  check (kind in ('avatar', 'buddy', 'cloud', 'border', 'sesh_border', 'other'));
-- Which look to draw. The site only knows the styles listed in rooms.css (data-border="...").
alter table public.shop_items add column if not exists style text;

insert into public.shop_items (kind, name, blurb, price, available, style, sort) values
  ('sesh_border', 'Gold', 'A thin gold line.', 10, true, 'gold', 200),
  ('sesh_border', 'Purple haze', 'A thin purple line.', 10, true, 'purple', 201),
  ('sesh_border', 'Leaf green', 'A thin green line.', 10, true, 'green', 202),
  ('sesh_border', 'Sunset', 'Orange fading into pink.', 15, true, 'sunset', 203),
  ('sesh_border', 'Rainbow', 'Every color, all the way around.', 20, true, 'rainbow', 204),
  ('sesh_border', 'Candy stripe', 'Red and white stripes.', 20, true, 'candy', 205),
  ('sesh_border', 'Checkers', 'Green and black checks.', 20, true, 'checkers', 206),
  ('sesh_border', 'Tie-dye', 'A swirl of colors.', 25, true, 'tiedye', 207)
on conflict (kind, name) do update set blurb = excluded.blurb, price = excluded.price,
  available = excluded.available, style = excluded.style, sort = excluded.sort;

alter table public.profiles add column if not exists sesh_border_id smallint
  references public.shop_items (id) on delete set null;

-- Pick one of your borders (or none) for your video box in Sesh Rooms.
create or replace function public.set_sesh_border(item smallint)
returns text
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if uid is null then raise exception 'Not signed in'; end if;
  if item is not null and not exists (
    select 1 from public.point_purchases pp join public.shop_items s on s.id = pp.item_id
    where pp.user_id = uid and pp.item_id = item and s.kind = 'sesh_border'
  ) then
    return 'not_owned';
  end if;
  update public.profiles set sesh_border_id = item where id = uid;
  return 'ok';
end;
$$;
revoke execute on function public.set_sesh_border(smallint) from public, anon;
grant execute on function public.set_sesh_border(smallint) to authenticated;

-- Your chosen border's style, for the Sesh Room join pass and Points Place.
create or replace function public.my_sesh_border()
returns table (item_id smallint, style text)
language sql stable security definer set search_path = '' as $$
  select s.id, s.style from public.profiles p join public.shop_items s on s.id = p.sesh_border_id
  where p.id = auth.uid();
$$;
revoke execute on function public.my_sesh_border() from public, anon;
grant execute on function public.my_sesh_border() to authenticated;
