-- Sesh Rooms: 👍 clouds in small rooms (JT, 2026-12-19). A comment floats up as a cloud at 4 👍,
-- but a 2- or 3-person room could never reach 4 (you can't 👍 your own comment). Now it floats when
-- everyone else in the room gave it 👍, capped at 4: 2 people = 1 👍, 3 people = 2, 5+ people = 4.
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
  needed := least(4, greatest(1, coalesce(people, 5) - 1));
  -- Floats to the top once (it stays up for 8 minutes from then).
  update public.room_comments
  set likes = n, floated_at = case when n >= needed then coalesce(floated_at, now()) else floated_at end
  where id = comment;
  return n;
end;
$$;
revoke execute on function public.toggle_comment_like(bigint) from public, anon;
grant execute on function public.toggle_comment_like(bigint) to authenticated;
