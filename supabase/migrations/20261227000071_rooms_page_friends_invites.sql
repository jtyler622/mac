-- Sesh Rooms page cleanup (JT, 2026-12-27):
-- 1. The page first shows live rooms your friends are hosting.
-- 2. An invited friend gets a notification titled "<username> invite: Let's Sesh".

-- Live rooms hosted by your friends (accepted friends only). invited = you can walk right in.
create or replace function public.friends_live_rooms()
returns table (
  id uuid, title text, topic text, host_username text, host_avatar text,
  on_camera integer, watching integer, invited boolean
)
language sql stable security definer set search_path = '' as $$
  select r.id, r.title, t.name, p.username, a.image_path, r.on_camera, r.watching, public.can_see_room(r.id)
  from public.sesh_rooms r
  join public.room_topics t on t.id = r.topic_id
  join public.profiles p on p.id = r.host_id
  left join public.avatars a on a.id = p.avatar_id
  where r.status = 'live' and r.ends_at > now() and r.heartbeat_at > now() - interval '2 minutes'
    and r.host_id <> auth.uid()
    and exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.requester_id = auth.uid() and f.addressee_id = r.host_id)
          or (f.addressee_id = auth.uid() and f.requester_id = r.host_id))
    )
  order by (r.on_camera * 2 + r.watching) desc, r.started_at desc;
$$;
revoke execute on function public.friends_live_rooms() from public, anon;
grant execute on function public.friends_live_rooms() to authenticated;

-- Every Sesh Room invite (from the start form or + Invite) sends the friend a notification.
create or replace function public.notify_room_invite()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  who text;
  room_title text;
begin
  select username into who from public.profiles where id = new.invited_by;
  select title into room_title from public.sesh_rooms where id = new.room_id;
  insert into public.user_notices (user_id, kind, title, body, link_label, link_href)
  values (
    new.user_id, 'room_invite',
    coalesce(who, 'A friend') || ' invite: Let''s Sesh',
    coalesce(who, 'A friend') || ' invited you to their Sesh Room "' || coalesce(room_title, 'Sesh Room') || '". Join the Sesh',
    'Join the Sesh',
    '/rooms/' || new.room_id
  );
  return new;
end;
$$;
drop trigger if exists room_invite_notice on public.room_invites;
create trigger room_invite_notice after insert on public.room_invites
  for each row execute function public.notify_room_invite();

-- Notifications show up right away, not only on the next page.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.user_notices; exception when duplicate_object then null; end;
  end if;
end $$;
