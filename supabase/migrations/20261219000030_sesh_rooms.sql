-- Sesh Rooms (JT, 2026-12-18): live video rooms of up to 8 people on camera, plus people watching.
-- Private only at launch: the host invites friends from their circle (friends and friends of friends).
-- Rooms run 45 free minutes; anyone in the room can add 30 more for 20 Joint Points.
-- The video itself runs on LiveKit; this file keeps who may join, the comments, bans and clips.

-- Topics ("Topics Users are Chatting About") ----------------------------------------
create table if not exists public.room_topics (
  id smallint generated always as identity primary key,
  name text not null unique,
  sort smallint not null default 0
);
alter table public.room_topics enable row level security;
drop policy if exists "Anyone can read room topics" on public.room_topics;
create policy "Anyone can read room topics" on public.room_topics for select using (true);
grant select on public.room_topics to anon, authenticated;

insert into public.room_topics (name, sort) values
  ('Pics', 1), ('Creative', 2), ('Smoking Pieces (Bongs, Bubblers, Bowls & Beyond)', 3), ('Artistic', 4),
  ('Videos', 5), ('Nature', 6), ('Stoned Philosophy', 7), ('Surveys', 8), ('Podcasts', 9),
  ('Smoking Methods (Vaporizers, Joints, Chillums, Apples etc)', 10), ('Bud Strains', 11), ('Terpenes', 12),
  ('Edibles', 13), ('Tincture', 14), ('Concentrates & Distillates', 15), ('Oils & Extracts', 16),
  ('Cannabis Brands & Companies', 17), ('Cannabis Stocks & NFT''s', 18), ('Cannabis Job Openings', 19),
  ('Video Games', 20), ('Games', 21), ('Articles', 22), ('Growing', 23), ('Memes', 24), ('Anime', 25),
  ('Music', 26), ('Pets', 27), ('Cooking/Baking', 28), ('Movies', 29), ('TV', 30), ('Mindfulness', 31),
  ('High LifeStyle', 32), ('Fashion', 33)
on conflict (name) do update set sort = excluded.sort;

-- Rooms ---------------------------------------------------------------------------
create table if not exists public.sesh_rooms (
  id uuid primary key default gen_random_uuid(),
  host_id uuid not null references public.profiles (id) on delete cascade,
  cohost_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(btrim(title)) between 3 and 80),
  topic_id smallint not null references public.room_topics (id),
  is_private boolean not null default true check (is_private),   -- public rooms come later
  locked boolean not null default false,                           -- host locked the room: nobody new gets in
  status text not null default 'live' check (status in ('live', 'ended')),
  started_at timestamptz not null default now(),
  ends_at timestamptz not null default now() + interval '45 minutes',
  ended_at timestamptz,
  -- Kept fresh by the host's page so the home page can rank by engagement.
  on_camera integer not null default 0,
  watching integer not null default 0,
  heartbeat_at timestamptz not null default now()
);
create index if not exists sesh_rooms_live_idx on public.sesh_rooms (status, heartbeat_at desc);
-- One live room per host at a time.
create unique index if not exists sesh_rooms_one_live_per_host on public.sesh_rooms (host_id) where status = 'live';
alter table public.sesh_rooms enable row level security;

create table if not exists public.room_invites (
  room_id uuid not null references public.sesh_rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  invited_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
create index if not exists room_invites_user_idx on public.room_invites (user_id);
alter table public.room_invites enable row level security;

-- Kicked people can't come back into that same room.
create table if not exists public.room_kicks (
  room_id uuid not null references public.sesh_rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kicked_by uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (room_id, user_id)
);
alter table public.room_kicks enable row level security;

-- Is this a room you're in? Host, co-host, invited, or Let's Sesh staff.
create or replace function public.can_see_room(room uuid, uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.sesh_rooms r
    where r.id = room
      and (uid in (r.host_id, r.cohost_id)
        or exists (select 1 from public.room_invites i where i.room_id = r.id and i.user_id = uid)
        or public.is_staff(uid))
  );
$$;
revoke execute on function public.can_see_room(uuid, uuid) from public, anon;
grant execute on function public.can_see_room(uuid, uuid) to authenticated;

create or replace function public.is_room_host(room uuid, uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.sesh_rooms r where r.id = room and uid in (r.host_id, r.cohost_id));
$$;
revoke execute on function public.is_room_host(uuid, uuid) from public, anon;
grant execute on function public.is_room_host(uuid, uuid) to authenticated;

drop policy if exists "People in a room can see it" on public.sesh_rooms;
create policy "People in a room can see it" on public.sesh_rooms for select to authenticated
  using (public.can_see_room(id));
grant select on public.sesh_rooms to authenticated;
-- Rooms change only through the functions below.

drop policy if exists "People in a room see who's invited" on public.room_invites;
create policy "People in a room see who's invited" on public.room_invites for select to authenticated
  using (public.can_see_room(room_id));
grant select on public.room_invites to authenticated;

drop policy if exists "Hosts see who they kicked" on public.room_kicks;
create policy "Hosts see who they kicked" on public.room_kicks for select to authenticated
  using (public.is_room_host(room_id) or user_id = (select auth.uid()));
grant select on public.room_kicks to authenticated;

-- Friends and friends of friends ("friends in my circle or a friend of someone in the circle").
create or replace function public.are_friends(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and least(f.requester_id, f.addressee_id) = least(a, b)
      and greatest(f.requester_id, f.addressee_id) = greatest(a, b)
  );
$$;
revoke execute on function public.are_friends(uuid, uuid) from public, anon;

create or replace function public.in_circle(host uuid, them uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  with host_friends as (
    select case when f.requester_id = host then f.addressee_id else f.requester_id end as id
    from public.friendships f
    where f.status = 'accepted' and host in (f.requester_id, f.addressee_id)
  )
  select host <> them and (
    exists (select 1 from host_friends where id = them)
    or exists (select 1 from host_friends hf where public.are_friends(hf.id, them))
  );
$$;
revoke execute on function public.in_circle(uuid, uuid) from public, anon;

-- Bans, strikes and lockouts --------------------------------------------------------
-- A host's ban keeps that person out of the host's rooms for good (until the host lifts it
-- in Settings). Bans from 3 different hosts within 30 days lock the person out of all
-- Sesh Rooms for 3 days. Getting locked out a second time restricts them until an admin
-- lifts it. Admins can also lock someone out sooner (admin_room_lockout).
create table if not exists public.host_bans (
  host_id uuid not null references public.profiles (id) on delete cascade,
  banned_id uuid not null references public.profiles (id) on delete cascade,
  room_id uuid references public.sesh_rooms (id) on delete set null,
  room_title text,
  reason text not null check (reason in ('violent', 'racist', 'spam', 'illegal_sale', 'jerk', 'other')),
  other_text text check (char_length(other_text) <= 300),
  created_at timestamptz not null default now(),
  lifted_at timestamptz,
  primary key (host_id, banned_id),
  check (host_id <> banned_id)
);
create index if not exists host_bans_banned_idx on public.host_bans (banned_id, created_at desc);
alter table public.host_bans enable row level security;
drop policy if exists "Hosts and staff see bans" on public.host_bans;
create policy "Hosts and staff see bans" on public.host_bans for select to authenticated
  using (host_id = (select auth.uid()) or public.is_staff());
grant select on public.host_bans to authenticated;

create table if not exists public.room_lockouts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('temporary', 'restricted')),
  starts_at timestamptz not null default now(),
  ends_at timestamptz,                    -- null = until an admin lifts it
  lifted_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,   -- null = automatic (3 strikes)
  note text
);
create index if not exists room_lockouts_user_idx on public.room_lockouts (user_id);
alter table public.room_lockouts enable row level security;
drop policy if exists "Users see their own lockouts" on public.room_lockouts;
create policy "Users see their own lockouts" on public.room_lockouts for select to authenticated
  using (user_id = (select auth.uid()) or public.is_staff());
grant select on public.room_lockouts to authenticated;

create or replace function public.room_locked_out(uid uuid default auth.uid())
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.room_lockouts l
    where l.user_id = uid and l.lifted_at is null and l.starts_at <= now()
      and (l.ends_at is null or l.ends_at > now())
  );
$$;
revoke execute on function public.room_locked_out(uuid) from public, anon;
grant execute on function public.room_locked_out(uuid) to authenticated;

-- Messages to one person (like "you've been banned"), shown as a pop-up on their next page.
create table if not exists public.user_notices (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  link_label text,
  link_href text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists user_notices_unread_idx on public.user_notices (user_id) where read_at is null;
alter table public.user_notices enable row level security;
drop policy if exists "Users see their own notices" on public.user_notices;
create policy "Users see their own notices" on public.user_notices for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.user_notices to authenticated;

create or replace function public.dismiss_notice(notice bigint)
returns void
language sql security definer set search_path = '' as $$
  update public.user_notices set read_at = now() where id = notice and user_id = auth.uid();
$$;
revoke execute on function public.dismiss_notice(bigint) from public, anon;
grant execute on function public.dismiss_notice(bigint) to authenticated;

-- Contact Us (the "click here" in the ban message pre-fills "Banned from a Sesh Room").
create table if not exists public.contact_messages (
  id bigint generated always as identity primary key,
  user_id uuid references public.profiles (id) on delete set null,
  reason text not null check (char_length(reason) between 1 and 60),
  subject text not null check (char_length(btrim(subject)) between 1 and 120),
  body text not null check (char_length(btrim(body)) between 1 and 4000),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
alter table public.contact_messages enable row level security;
drop policy if exists "Staff read contact messages" on public.contact_messages;
create policy "Staff read contact messages" on public.contact_messages for select to authenticated
  using (public.is_staff() or user_id = (select auth.uid()));
drop policy if exists "Signed-in users send contact messages" on public.contact_messages;
create policy "Signed-in users send contact messages" on public.contact_messages for insert to authenticated
  with check (user_id = (select auth.uid()) and handled_at is null);
grant select, insert on public.contact_messages to authenticated;

-- Words that point to selling (black or grey market deals). Sesh Rooms are for hanging out,
-- not buying. Checked on room titles and comments, along with the slur list (name_is_blocked).
create or replace function public.is_sale_talk(body text)
returns boolean
language sql immutable set search_path = '' as $$
  select coalesce(body, '') ~* (
    '(venmo|cash ?app|zelle|paypal|apple ?pay|\mcashtag|\$[a-z][a-z0-9_]{2,}'
    || '|\mplugs?\M|hmu|hit me up|\mdm me|\mdm for|text me|\mtelegram|\mwickr|\msignal me|\msnap me'
    || '|for sale|\mselling\M|\msell(ing)? (you|ya|u)\M|\mi sell|\mpre-?orders?'
    || '|\$ ?\d|\d+ ?(dollars|bucks)\M|\d+ ?(for|per|a|an) ?(g|gram|8th|eighth|quarter|qp|oz|zip|half|cart|pen)s?\M'
    || '|\m(zips|qps|elbows|lbs|pounds) (for|of)\M)'
  );
$$;

-- Returns null when the text is fine, otherwise the reason to show.
create or replace function public.room_text_problem(body text)
returns text
language sql stable security definer set search_path = '' as $$
  select case
    when public.name_is_blocked(body) then 'That has words that aren''t allowed on Let''s Sesh.'
    when public.is_sale_talk(body) then 'Buying and selling isn''t allowed in Sesh Rooms (no prices, payment apps or "plugs").'
  end;
$$;
revoke execute on function public.room_text_problem(text) from public, anon;
grant execute on function public.room_text_problem(text) to authenticated;

-- Starting, changing and ending rooms ------------------------------------------------
-- Returns the new room's id. Errors carry the reason to show.
create or replace function public.start_sesh_room(room_title text, topic smallint, invitees uuid[] default '{}')
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  problem text;
  room uuid;
  them uuid;
begin
  if me is null then raise exception 'Sign in to start a Sesh Room'; end if;
  if public.room_locked_out(me) then raise exception 'You can''t start Sesh Rooms right now because of recent bans.'; end if;
  if char_length(btrim(coalesce(room_title, ''))) < 3 then raise exception 'Give your Sesh Room a title (at least 3 letters).'; end if;
  if char_length(btrim(room_title)) > 80 then raise exception 'Keep the title to 80 letters or fewer.'; end if;
  problem := public.room_text_problem(room_title);
  if problem is not null then raise exception '%', problem; end if;
  if not exists (select 1 from public.room_topics where id = topic) then raise exception 'Pick the topic you''re chatting about.'; end if;

  if (select state from public.video_budget()) = 'paused' then
    raise exception 'Sesh Rooms are taking a break until next month (we hit this month''s free video limit). Thanks for hanging out so much!';
  end if;
  -- Rate limit: at most 6 rooms an hour.
  if (select count(*) from public.sesh_rooms where host_id = me and started_at > now() - interval '1 hour') >= 6 then
    raise exception 'You''ve started a lot of rooms this hour. Try again a little later.';
  end if;
  -- Close any room this host left open (closed tab, lost connection).
  update public.sesh_rooms set status = 'ended', ended_at = now() where host_id = me and status = 'live';

  insert into public.sesh_rooms (host_id, title, topic_id) values (me, btrim(room_title), topic) returning id into room;
  foreach them in array coalesce(invitees, '{}') loop
    perform public.invite_to_room(room, them);
  end loop;
  return room;
end;
$$;
revoke execute on function public.start_sesh_room(text, smallint, uuid[]) from public, anon;
grant execute on function public.start_sesh_room(text, smallint, uuid[]) to authenticated;

-- Returns 'invited', 'already', 'not_in_circle', 'banned' or 'locked_out'.
create or replace function public.invite_to_room(room uuid, them uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  r public.sesh_rooms;
begin
  select * into r from public.sesh_rooms where id = room;
  if not found or r.status <> 'live' or auth.uid() not in (r.host_id, coalesce(r.cohost_id, r.host_id)) then
    raise exception 'Only the host can invite people';
  end if;
  if exists (select 1 from public.room_invites where room_id = room and user_id = them) then return 'already'; end if;
  -- Rate limit: 60 invites per room.
  if (select count(*) from public.room_invites where room_id = room) >= 60 then raise exception 'That''s the most invites one room can have.'; end if;
  if not public.in_circle(r.host_id, them) then return 'not_in_circle'; end if;
  if exists (select 1 from public.host_bans b where b.host_id = r.host_id and b.banned_id = them and b.lifted_at is null) then
    return 'banned';
  end if;
  if public.room_locked_out(them) then return 'locked_out'; end if;
  insert into public.room_invites (room_id, user_id, invited_by) values (room, them, auth.uid());
  -- A kick ends when the host invites the person back on purpose.
  delete from public.room_kicks where room_id = room and user_id = them;
  return 'invited';
end;
$$;
revoke execute on function public.invite_to_room(uuid, uuid) from public, anon;
grant execute on function public.invite_to_room(uuid, uuid) to authenticated;

-- People the host can invite: friends first, then friends of friends.
create or replace function public.room_invite_options(room uuid)
returns table (user_id uuid, username text, display_name text, avatar_path text, relation text, invited boolean)
language sql stable security definer set search_path = '' as $$
  with r as (select * from public.sesh_rooms where id = room and auth.uid() in (host_id, cohost_id)),
  friends as (
    select case when f.requester_id = r.host_id then f.addressee_id else f.requester_id end as id
    from public.friendships f, r
    where f.status = 'accepted' and r.host_id in (f.requester_id, f.addressee_id)
  ),
  fof as (
    select distinct case when f.requester_id = fr.id then f.addressee_id else f.requester_id end as id
    from public.friendships f join friends fr on fr.id in (f.requester_id, f.addressee_id)
    where f.status = 'accepted'
  ),
  everyone as (
    select id, 'friend' as relation from friends
    union all
    select id, 'friend of a friend' from fof where id not in (select id from friends)
  )
  select p.id, p.username, p.display_name, a.image_path, e.relation,
         exists (select 1 from public.room_invites i where i.room_id = room and i.user_id = p.id)
  from everyone e
  join public.profiles p on p.id = e.id
  left join public.avatars a on a.id = p.avatar_id
  cross join r
  where p.id <> r.host_id
    and not exists (select 1 from public.host_bans b where b.host_id = r.host_id and b.banned_id = p.id and b.lifted_at is null)
  order by (e.relation = 'friend') desc, lower(p.display_name);
$$;
revoke execute on function public.room_invite_options(uuid) from public, anon;
grant execute on function public.room_invite_options(uuid) to authenticated;

-- Before a room exists (the start pop-up): your friends, then friends of friends.
create or replace function public.my_room_circle()
returns table (user_id uuid, username text, display_name text, avatar_path text, relation text)
language sql stable security definer set search_path = '' as $$
  with friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
    from public.friendships f
    where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
  ),
  fof as (
    select distinct case when f.requester_id = fr.id then f.addressee_id else f.requester_id end as id
    from public.friendships f join friends fr on fr.id in (f.requester_id, f.addressee_id)
    where f.status = 'accepted'
  ),
  everyone as (
    select id, 'friend' as relation from friends
    union all
    select id, 'friend of a friend' from fof where id not in (select id from friends)
  )
  select p.id, p.username, p.display_name, a.image_path, e.relation
  from everyone e
  join public.profiles p on p.id = e.id
  left join public.avatars a on a.id = p.avatar_id
  where p.id <> auth.uid()
    and not exists (select 1 from public.host_bans b where b.host_id = auth.uid() and b.banned_id = p.id and b.lifted_at is null)
  order by (e.relation = 'friend') desc, lower(p.display_name);
$$;
revoke execute on function public.my_room_circle() from public, anon;
grant execute on function public.my_room_circle() to authenticated;

create or replace function public.update_sesh_room(room uuid, room_title text, topic smallint)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  problem text;
begin
  if not public.is_room_host(room) then raise exception 'Only the host can change the title or topic'; end if;
  if char_length(btrim(coalesce(room_title, ''))) not between 3 and 80 then raise exception 'Titles are 3 to 80 letters.'; end if;
  problem := public.room_text_problem(room_title);
  if problem is not null then raise exception '%', problem; end if;
  update public.sesh_rooms set title = btrim(room_title), topic_id = topic where id = room and status = 'live';
end;
$$;
revoke execute on function public.update_sesh_room(uuid, text, smallint) from public, anon;
grant execute on function public.update_sesh_room(uuid, text, smallint) to authenticated;

-- The original host hands the co-host spot to someone in the room, or takes it back (null).
create or replace function public.set_room_cohost(room uuid, them uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.sesh_rooms where id = room and host_id = auth.uid() and status = 'live') then
    raise exception 'Only the person who started the room can pick a co-host';
  end if;
  if them is not null and not exists (select 1 from public.room_invites where room_id = room and user_id = them) then
    raise exception 'Co-hosts must be in the room';
  end if;
  update public.sesh_rooms set cohost_id = them where id = room;
end;
$$;
revoke execute on function public.set_room_cohost(uuid, uuid) from public, anon;
grant execute on function public.set_room_cohost(uuid, uuid) to authenticated;

-- Free-tier guard (JT, 2026-12-18): LiveKit's free plan is about 5,000 person-minutes a month
-- (everyone connected counts, watching too). We estimate use from the room pages' check-ins,
-- warn admins at 80% and pause new rooms (and extra time) near the cap.
create table if not exists public.room_settings (
  id boolean primary key default true check (id),
  monthly_minutes_cap integer not null default 5000,
  warn_at numeric not null default 0.8,
  pause_at numeric not null default 0.95
);
insert into public.room_settings (id) values (true) on conflict do nothing;
alter table public.room_settings enable row level security;
drop policy if exists "Anyone signed in reads room settings" on public.room_settings;
create policy "Anyone signed in reads room settings" on public.room_settings for select to authenticated using (true);
grant select on public.room_settings to authenticated;

create table if not exists public.video_usage (
  month date primary key,
  person_minutes numeric not null default 0
);
alter table public.video_usage enable row level security;
drop policy if exists "Staff see video usage" on public.video_usage;
create policy "Staff see video usage" on public.video_usage for select to authenticated using (public.is_staff());
grant select on public.video_usage to authenticated;

alter table public.sesh_rooms add column if not exists usage_counted_at timestamptz;

-- 'ok', 'warn' (80%+) or 'paused' (near the cap). Everyone can ask; only staff see the numbers.
create or replace function public.video_budget()
returns table (state text, used integer, cap integer)
language sql stable security definer set search_path = '' as $$
  select
    case when u.m >= s.monthly_minutes_cap * s.pause_at then 'paused'
         when u.m >= s.monthly_minutes_cap * s.warn_at then 'warn' else 'ok' end,
    case when public.is_staff() then u.m::integer end,
    case when public.is_staff() then s.monthly_minutes_cap end
  from public.room_settings s,
       (select coalesce((select person_minutes from public.video_usage
                         where month = date_trunc('month', now())::date), 0) as m) u;
$$;
revoke execute on function public.video_budget() from public, anon;
grant execute on function public.video_budget() to authenticated;

-- Each room page checks in every 30 seconds with how many are on camera and watching.
-- The home page ranks rooms with these numbers, and each check-in (at most one per room
-- every 25 seconds, whoever sends it) adds that half minute of video to this month's total.
create or replace function public.room_heartbeat(room uuid, cams integer, viewers integer)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  people integer := greatest(0, least(cams, 8)) + greatest(0, least(viewers, 60));
  since timestamptz;
begin
  if not public.can_see_room(room) then return; end if;
  select usage_counted_at into since from public.sesh_rooms where id = room and status = 'live' for update;
  if not found then return; end if;
  if since is not null and since > now() - interval '25 seconds' then return; end if;
  update public.sesh_rooms
  set on_camera = greatest(0, least(cams, 8)), watching = greatest(0, least(viewers, 60)),
      heartbeat_at = now(), usage_counted_at = now()
  where id = room;
  insert into public.video_usage (month, person_minutes)
  values (date_trunc('month', now())::date,
          people * least(extract(epoch from now() - coalesce(since, now() - interval '30 seconds')), 90) / 60.0)
  on conflict (month) do update set person_minutes = public.video_usage.person_minutes + excluded.person_minutes;
end;
$$;
revoke execute on function public.room_heartbeat(uuid, integer, integer) from public, anon;
grant execute on function public.room_heartbeat(uuid, integer, integer) to authenticated;

-- Hosts end a room any time. Anyone in it can close it once time is up.
create or replace function public.end_sesh_room(room uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.sesh_rooms;
begin
  select * into r from public.sesh_rooms where id = room;
  if not found then return; end if;
  if not (public.is_room_host(room) or (public.can_see_room(room) and r.ends_at <= now())) then
    raise exception 'Only the host can end the room';
  end if;
  update public.sesh_rooms set status = 'ended', ended_at = now() where id = room and status = 'live';
  -- "For the Sesh" pins end with the room.
  delete from public.room_pins where room_id = room and scope = 'sesh';
end;
$$;

-- Time limit: +30 minutes for 20 Joint Points --------------------------------------
create table if not exists public.room_extensions (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.sesh_rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  price integer not null check (price >= 0),
  minutes integer not null check (minutes > 0),
  created_at timestamptz not null default now()
);
alter table public.room_extensions enable row level security;
drop policy if exists "People in a room see its extensions" on public.room_extensions;
create policy "People in a room see its extensions" on public.room_extensions for select to authenticated
  using (user_id = (select auth.uid()) or public.can_see_room(room_id));
grant select on public.room_extensions to authenticated;

-- Spent points now include room time.
create or replace function public.my_points()
returns table (earned integer, spent integer, balance integer)
language sql stable security definer set search_path = '' as $$
  with e as (
    select
      (select count(*)::integer from public.joint_points jp
         join public.strain_logs l on l.id = jp.log_id
        where l.user_id = auth.uid() and jp.giver_id <> auth.uid())
      + (select count(*)::integer from public.strain_logs l where l.user_id = auth.uid()) as n
  ),
  s as (
    select (select coalesce(sum(price), 0) from public.point_purchases where user_id = auth.uid())
         + (select coalesce(sum(price), 0) from public.room_extensions where user_id = auth.uid()) as n
  )
  select e.n, s.n::integer, (e.n - s.n)::integer from e, s;
$$;
revoke execute on function public.my_points() from public, anon;
grant execute on function public.my_points() to authenticated;

-- Returns 'extended' or 'short' (not enough Joint Points). Raises if the room is over.
create or replace function public.extend_sesh_room(room uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  bal integer;
  price constant integer := 20;
begin
  if uid is null or not public.can_see_room(room) then raise exception 'You''re not in this room'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 42));
  if not exists (select 1 from public.sesh_rooms where id = room and status = 'live') then
    raise exception 'This Sesh Room has ended';
  end if;
  if (select state from public.video_budget()) = 'paused' then
    raise exception 'We''re at this month''s free video limit, so rooms can''t get extra time right now.';
  end if;
  select balance into bal from public.my_points();
  if bal < price then return 'short'; end if;
  insert into public.room_extensions (room_id, user_id, price, minutes) values (room, uid, price, 30);
  -- Time added after the clock ran out counts from now.
  update public.sesh_rooms set ends_at = greatest(ends_at, now()) + interval '30 minutes' where id = room;
  return 'extended';
end;
$$;
revoke execute on function public.extend_sesh_room(uuid) from public, anon;
grant execute on function public.extend_sesh_room(uuid) to authenticated;

-- Who may join, checked by the server before it hands out a LiveKit pass.
-- Returns 'host', 'cohost' or 'guest', or a reason: 'not_found', 'ended', 'not_invited',
-- 'kicked', 'banned', 'locked_out'.
create or replace function public.room_join_check(room uuid)
returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  r public.sesh_rooms;
begin
  select * into r from public.sesh_rooms where id = room;
  if not found or uid is null then return 'not_found'; end if;
  if r.status <> 'live' or r.ends_at <= now() then return 'ended'; end if;
  if uid = r.host_id then return 'host'; end if;
  if public.room_locked_out(uid) then return 'locked_out'; end if;
  if exists (select 1 from public.host_bans b where b.host_id = r.host_id and b.banned_id = uid and b.lifted_at is null) then
    return 'banned';
  end if;
  if exists (select 1 from public.room_kicks k where k.room_id = room and k.user_id = uid) then return 'kicked'; end if;
  if uid = r.cohost_id then return 'cohost'; end if;
  if exists (select 1 from public.room_invites i where i.room_id = room and i.user_id = uid) then
    -- A locked room keeps out anyone who isn't already inside (the server checks who's connected).
    return case when r.locked then 'guest_locked' else 'guest' end;
  end if;
  return 'not_invited';
end;
$$;
revoke execute on function public.room_join_check(uuid) from public, anon;
grant execute on function public.room_join_check(uuid) to authenticated;

-- Lock or unlock the room: while locked, invited people who aren't already inside can't join.
create or replace function public.lock_sesh_room(room uuid, lock_it boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_room_host(room) then raise exception 'Only the host can lock the room'; end if;
  update public.sesh_rooms set locked = lock_it where id = room and status = 'live';
end;
$$;
revoke execute on function public.lock_sesh_room(uuid, boolean) from public, anon;
grant execute on function public.lock_sesh_room(uuid, boolean) to authenticated;

-- Take back an invite (and remove them from the room).
create or replace function public.uninvite_from_room(room uuid, them uuid)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_room_host(room) then raise exception 'Only the host can do that'; end if;
  if them = (select host_id from public.sesh_rooms where id = room) then raise exception 'The host can''t be uninvited'; end if;
  delete from public.room_invites where room_id = room and user_id = them;
  update public.sesh_rooms set cohost_id = null where id = room and cohost_id = them;
end;
$$;
revoke execute on function public.uninvite_from_room(uuid, uuid) from public, anon;
grant execute on function public.uninvite_from_room(uuid, uuid) to authenticated;

-- Kick: out of this room until the host invites them again.
create or replace function public.kick_from_room(room uuid, them uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.sesh_rooms;
begin
  select * into r from public.sesh_rooms where id = room;
  if not found or not public.is_room_host(room) then raise exception 'Only the host can kick people'; end if;
  if them = auth.uid() or them = r.host_id then raise exception 'The host can''t be kicked'; end if;
  insert into public.room_kicks (room_id, user_id, kicked_by) values (room, them, auth.uid())
  on conflict (room_id, user_id) do nothing;
  if r.cohost_id = them then update public.sesh_rooms set cohost_id = null where id = room; end if;
end;
$$;
revoke execute on function public.kick_from_room(uuid, uuid) from public, anon;
grant execute on function public.kick_from_room(uuid, uuid) to authenticated;

-- Ban: kicked now, kept out of the host's rooms for good, and a strike toward a lockout.
-- Returns the number of different hosts who banned them in the last 30 days.
create or replace function public.ban_from_rooms(room uuid, them uuid, why text, other text default null)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  r public.sesh_rooms;
  host_name text;
  why_label text;
  strikes integer;
  past_lockouts integer;
begin
  select * into r from public.sesh_rooms where id = room;
  if not found or not public.is_room_host(room) then raise exception 'Only the host can ban people'; end if;
  if them = r.host_id or them = auth.uid() then raise exception 'The host can''t be banned'; end if;
  if why = 'other' and char_length(btrim(coalesce(other, ''))) = 0 then raise exception 'Tell us a little about why.'; end if;

  perform public.kick_from_room(room, them);
  -- A ban belongs to the room's original host, even when the co-host does it.
  insert into public.host_bans (host_id, banned_id, room_id, room_title, reason, other_text)
  values (r.host_id, them, room, r.title, why, nullif(btrim(coalesce(other, '')), ''))
  on conflict (host_id, banned_id) do update
    set room_id = excluded.room_id, room_title = excluded.room_title, reason = excluded.reason,
        other_text = excluded.other_text, created_at = now(), lifted_at = null;

  select count(distinct b.host_id) into strikes from public.host_bans b
  where b.banned_id = them and b.lifted_at is null and b.created_at > now() - interval '30 days';

  select p.username into host_name from public.profiles p where p.id = r.host_id;
  why_label := case why
    when 'violent' then 'violent, aggressive or inappropriate language or behavior'
    when 'racist' then 'racist or discriminatory language or behavior'
    when 'spam' then 'spamming'
    when 'illegal_sale' then 'promoting illegal sale of cannabis'
    when 'jerk' then 'being a jerk'
    else 'breaking the vibe' end;

  if strikes >= 3 and not public.room_locked_out(them) then
    select count(*) into past_lockouts from public.room_lockouts where user_id = them;
    if past_lockouts = 0 then
      insert into public.room_lockouts (user_id, kind, ends_at, note)
      values (them, 'temporary', now() + interval '3 days', '3 bans from different hosts within 30 days');
    else
      insert into public.room_lockouts (user_id, kind, ends_at, note)
      values (them, 'restricted', null, 'Locked out again after an earlier lockout');
    end if;
  end if;

  insert into public.user_notices (user_id, kind, title, body, link_label, link_href)
  values (
    them, 'room_ban', 'Hey there!',
    format('Looks like you''ve been banned from %s''s Sesh Room "%s" for %s. This type of behavior is not our vibe and is not tolerated in any capacity. ', host_name, r.title, why_label)
    || case
         when strikes >= 3 and past_lockouts > 0 then 'You''ve now been banned by 3 different hosts again, so your account is restricted from joining any Sesh Rooms until our team reviews it. '
         when strikes >= 3 then 'That''s 3 bans from different hosts, so you''re now temporarily banned from joining any Sesh Rooms for the next 3 days. If you get yourself banned again, your account will be restricted from joining any Sesh Rooms. '
         else format('That''s strike %s of 3. Three bans from different hosts within 30 days means no Sesh Rooms for 3 days. ', strikes)
       end
    || 'If you think there has been a mistake, click here to send admins a message in an attempt to correct the mistake. Be cool next time. If not, you have been warned.',
    'click here', '/contact?reason=room_ban'
  );
  return strikes;
end;
$$;
revoke execute on function public.ban_from_rooms(uuid, uuid, text, text) from public, anon;
grant execute on function public.ban_from_rooms(uuid, uuid, text, text) to authenticated;

-- Settings: people you've banned, and lifting a ban.
create or replace function public.my_room_bans()
returns table (banned_id uuid, username text, display_name text, reason text, room_title text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.banned_id, p.username, p.display_name, b.reason, b.room_title, b.created_at
  from public.host_bans b join public.profiles p on p.id = b.banned_id
  where b.host_id = auth.uid() and b.lifted_at is null
  order by b.created_at desc;
$$;
revoke execute on function public.my_room_bans() from public, anon;
grant execute on function public.my_room_bans() to authenticated;

create or replace function public.lift_room_ban(them uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.host_bans set lifted_at = now() where host_id = auth.uid() and banned_id = them and lifted_at is null;
$$;
revoke execute on function public.lift_room_ban(uuid) from public, anon;
grant execute on function public.lift_room_ban(uuid) to authenticated;

-- Admins and moderators: lock someone out sooner, or lift a lockout.
create or replace function public.admin_room_lockout(them uuid, days integer, why text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'Staff only'; end if;
  if days is null or days <= 0 then
    update public.room_lockouts set lifted_at = now() where user_id = them and lifted_at is null;
  else
    insert into public.room_lockouts (user_id, kind, ends_at, created_by, note)
    values (them, 'temporary', now() + make_interval(days => days), auth.uid(), why);
  end if;
end;
$$;
revoke execute on function public.admin_room_lockout(uuid, integer, text) from public, anon;
grant execute on function public.admin_room_lockout(uuid, integer, text) to authenticated;

-- Reports from people in a room (not just hosts): go to Let's Sesh staff.
create table if not exists public.room_reports (
  id bigint generated always as identity primary key,
  room_id uuid references public.sesh_rooms (id) on delete set null,
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_id uuid references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('person', 'nudity_check', 'comment')),
  reason text not null check (char_length(reason) between 1 and 60),
  details text check (char_length(details) <= 1000),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
alter table public.room_reports enable row level security;
drop policy if exists "Staff read room reports" on public.room_reports;
create policy "Staff read room reports" on public.room_reports for select to authenticated
  using (public.is_staff());
drop policy if exists "People in a room can report" on public.room_reports;
create policy "People in a room can report" on public.room_reports for insert to authenticated
  with check (reporter_id = (select auth.uid()) and handled_at is null and (room_id is null or public.can_see_room(room_id)));
grant select, insert on public.room_reports to authenticated;

-- Comments, 👍 and pins ----------------------------------------------------------------
create table if not exists public.room_comments (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.sesh_rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  username text not null,              -- copied so the live feed needs no extra lookups
  body text not null check (char_length(btrim(body)) between 1 and 300),
  likes integer not null default 0,
  floated_at timestamptz,              -- set when it reaches 4 👍 and floats to the top
  hidden boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists room_comments_room_idx on public.room_comments (room_id, created_at desc);
alter table public.room_comments enable row level security;
drop policy if exists "People in a room read its comments" on public.room_comments;
create policy "People in a room read its comments" on public.room_comments for select to authenticated
  using (public.can_see_room(room_id));
grant select on public.room_comments to authenticated;

create table if not exists public.room_comment_likes (
  comment_id bigint not null references public.room_comments (id) on delete cascade,
  room_id uuid not null references public.sesh_rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (comment_id, user_id)
);
alter table public.room_comment_likes enable row level security;
drop policy if exists "People see their own comment likes" on public.room_comment_likes;
create policy "People see their own comment likes" on public.room_comment_likes for select to authenticated
  using (user_id = (select auth.uid()));
grant select on public.room_comment_likes to authenticated;

-- Returns the new comment's id. Errors carry the reason to show.
create or replace function public.post_room_comment(room uuid, message text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  problem text;
  new_id bigint;
begin
  if public.room_join_check(room) not in ('host', 'cohost', 'guest', 'guest_locked') then
    raise exception 'You can''t comment in this room right now';
  end if;
  if char_length(btrim(coalesce(message, ''))) = 0 then raise exception 'Type a comment first.'; end if;
  if char_length(btrim(message)) > 300 then raise exception 'Keep comments to 300 letters or fewer.'; end if;
  problem := public.room_text_problem(message);
  if problem is not null then raise exception '%', problem; end if;
  -- Slow down floods: at most 5 comments in 10 seconds.
  if (select count(*) from public.room_comments c
      where c.room_id = room and c.user_id = uid and c.created_at > now() - interval '10 seconds') >= 5 then
    raise exception 'Slow down a little, you''re commenting really fast.';
  end if;
  insert into public.room_comments (room_id, user_id, username, body)
  select room, uid, p.username, btrim(message) from public.profiles p where p.id = uid
  returning id into new_id;
  return new_id;
end;
$$;
revoke execute on function public.post_room_comment(uuid, text) from public, anon;
grant execute on function public.post_room_comment(uuid, text) to authenticated;

-- 👍 on or off. Returns the new count. You can't 👍 your own comment.
create or replace function public.toggle_comment_like(comment bigint)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c public.room_comments;
  n integer;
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
  -- 4 or more 👍 floats it to the top (once; it stays up for 8 minutes from then).
  update public.room_comments
  set likes = n, floated_at = case when n >= 4 then coalesce(floated_at, now()) else floated_at end
  where id = comment;
  return n;
end;
$$;
revoke execute on function public.toggle_comment_like(bigint) from public, anon;
grant execute on function public.toggle_comment_like(bigint) to authenticated;

-- Hosts can hide a comment (it leaves the room for everyone).
create or replace function public.hide_room_comment(comment bigint)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  room uuid;
begin
  select room_id into room from public.room_comments where id = comment;
  if room is null or not (public.is_room_host(room) or public.is_staff()) then raise exception 'Only the host can hide comments'; end if;
  update public.room_comments set hidden = true where id = comment;
  delete from public.room_pins where comment_id = comment;
end;
$$;
revoke execute on function public.hide_room_comment(bigint) from public, anon;
grant execute on function public.hide_room_comment(bigint) to authenticated;

-- Pins: "For the Sesh" (gone when the room ends) or "Indefinitely" (shows in every room
-- this host starts, until they unpin it). The words are copied so they outlive the room.
create table if not exists public.room_pins (
  id bigint generated always as identity primary key,
  host_id uuid not null references public.profiles (id) on delete cascade,
  room_id uuid references public.sesh_rooms (id) on delete set null,
  comment_id bigint references public.room_comments (id) on delete set null,
  username text not null,
  body text not null,
  likes integer not null default 0,
  scope text not null check (scope in ('sesh', 'forever')),
  created_at timestamptz not null default now()
);
create unique index if not exists room_pins_comment_key on public.room_pins (host_id, comment_id);
alter table public.room_pins enable row level security;
-- Seen by anyone in a room this host runs now (or the host themself).
drop policy if exists "People in the host's room see pins" on public.room_pins;
create policy "People in the host's room see pins" on public.room_pins for select to authenticated
  using (
    host_id = (select auth.uid())
    or exists (select 1 from public.sesh_rooms r where r.host_id = room_pins.host_id and r.status = 'live' and public.can_see_room(r.id))
  );
grant select on public.room_pins to authenticated;

-- scope: 'sesh', 'forever' or 'unpin'.
create or replace function public.pin_room_comment(comment bigint, how text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.room_comments;
  host uuid;
begin
  select * into c from public.room_comments where id = comment;
  if not found or not public.is_room_host(c.room_id) then raise exception 'Only the host can pin comments'; end if;
  select host_id into host from public.sesh_rooms where id = c.room_id;
  if how = 'unpin' then
    delete from public.room_pins where host_id = host and comment_id = comment;
  elsif how in ('sesh', 'forever') then
    insert into public.room_pins (host_id, room_id, comment_id, username, body, likes, scope)
    values (host, c.room_id, comment, c.username, c.body, c.likes, how)
    on conflict (host_id, comment_id) do update set scope = excluded.scope, room_id = excluded.room_id;
  else
    raise exception 'Unknown pin choice';
  end if;
end;
$$;
revoke execute on function public.pin_room_comment(bigint, text) from public, anon;
grant execute on function public.pin_room_comment(bigint, text) to authenticated;

-- Unpin by pin id (for "Indefinitely" pins carried over from an older room).
create or replace function public.unpin_room_pin(pin bigint)
returns void
language sql security definer set search_path = '' as $$
  delete from public.room_pins p
  where p.id = pin
    and exists (select 1 from public.sesh_rooms r where r.host_id = p.host_id and r.status = 'live' and auth.uid() in (r.host_id, r.cohost_id));
$$;
revoke execute on function public.unpin_room_pin(bigint) from public, anon;
grant execute on function public.unpin_room_pin(bigint) to authenticated;

-- end_sesh_room uses room_pins, so it's granted after the table exists.
revoke execute on function public.end_sesh_room(uuid) from public, anon;
grant execute on function public.end_sesh_room(uuid) to authenticated;

-- Clips --------------------------------------------------------------------------------
-- Anyone in a room can save the last ~15 seconds as a clip and trim it (3 to 17 seconds).
-- Clips go to the HOST's profile, never automatically: the host posts or tosses each one.
create table if not exists public.room_clips (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.sesh_rooms (id) on delete set null,
  host_id uuid not null references public.profiles (id) on delete cascade,
  clipper_id uuid not null references public.profiles (id) on delete cascade,
  storage_path text not null unique,
  room_title text not null,
  topic_id smallint references public.room_topics (id),
  caption text check (char_length(caption) <= 120),
  trim_start real not null default 0 check (trim_start >= 0),
  trim_end real not null check (trim_end > trim_start and trim_end - trim_start between 2.5 and 17.5),
  status text not null default 'pending' check (status in ('pending', 'posted', 'tossed')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
create index if not exists room_clips_host_idx on public.room_clips (host_id, status, created_at desc);
alter table public.room_clips enable row level security;
drop policy if exists "Clips: posted ones for everyone signed in, pending for host and clipper" on public.room_clips;
create policy "Clips: posted ones for everyone signed in, pending for host and clipper" on public.room_clips
  for select to authenticated
  using (status = 'posted' or (select auth.uid()) in (host_id, clipper_id) or public.is_staff());
grant select on public.room_clips to authenticated;

create or replace function public.submit_room_clip(room uuid, path text, t_start real, t_end real, clip_caption text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  r public.sesh_rooms;
  new_id uuid;
begin
  if public.room_join_check(room) not in ('host', 'cohost', 'guest', 'guest_locked') then raise exception 'You''re not in this room'; end if;
  if path is null or split_part(path, '/', 1) <> auth.uid()::text then raise exception 'Upload the clip first'; end if;
  if clip_caption is not null and public.room_text_problem(clip_caption) is not null then
    raise exception '%', public.room_text_problem(clip_caption);
  end if;
  if (select count(*) from public.room_clips where clipper_id = auth.uid() and created_at > now() - interval '10 minutes') >= 10 then
    raise exception 'That''s a lot of clips. Give it a few minutes.';
  end if;
  select * into r from public.sesh_rooms where id = room;
  insert into public.room_clips (room_id, host_id, clipper_id, storage_path, room_title, topic_id, caption, trim_start, trim_end)
  values (room, r.host_id, auth.uid(), path, r.title, r.topic_id, nullif(btrim(coalesce(clip_caption, '')), ''), t_start, t_end)
  returning id into new_id;
  return new_id;
end;
$$;
revoke execute on function public.submit_room_clip(uuid, text, real, real, text) from public, anon;
grant execute on function public.submit_room_clip(uuid, text, real, real, text) to authenticated;

-- The host posts a clip to their profile or tosses it. how: 'post' or 'toss'.
create or replace function public.review_room_clip(clip uuid, how text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if how not in ('post', 'toss') then raise exception 'Unknown choice'; end if;
  update public.room_clips
  set status = case how when 'post' then 'posted' else 'tossed' end, reviewed_at = now()
  where id = clip and host_id = auth.uid();
  if not found then raise exception 'Only the host can post or toss this clip'; end if;
end;
$$;
revoke execute on function public.review_room_clip(uuid, text) from public, anon;
grant execute on function public.review_room_clip(uuid, text) to authenticated;

-- Delete a clip: the person who made it, or the host whose profile it's on. Returns the file path
-- so the app can remove the video file from storage too.
create or replace function public.delete_room_clip(clip uuid)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  path text;
begin
  delete from public.room_clips
  where id = clip and (auth.uid() in (host_id, clipper_id) or public.is_staff())
  returning storage_path into path;
  if path is null then raise exception 'You can''t delete this clip'; end if;
  return path;
end;
$$;
revoke execute on function public.delete_room_clip(uuid) from public, anon;
grant execute on function public.delete_room_clip(uuid) to authenticated;

-- The home page: live rooms you're in, ranked by engagement (on camera + watching).
-- Rooms whose host page went quiet for 2 minutes are treated as closed.
create or replace function public.live_sesh_rooms()
returns table (
  id uuid, title text, topic_id smallint, topic text, host_id uuid, host_username text, host_avatar text,
  on_camera integer, watching integer, started_at timestamptz, ends_at timestamptz, is_mine boolean
)
language sql stable security definer set search_path = '' as $$
  select r.id, r.title, r.topic_id, t.name, r.host_id, p.username, a.image_path,
         r.on_camera, r.watching, r.started_at, r.ends_at, r.host_id = auth.uid()
  from public.sesh_rooms r
  join public.room_topics t on t.id = r.topic_id
  join public.profiles p on p.id = r.host_id
  left join public.avatars a on a.id = p.avatar_id
  where r.status = 'live' and r.ends_at > now() and r.heartbeat_at > now() - interval '2 minutes'
    and public.can_see_room(r.id)
  order by (r.on_camera * 2 + r.watching) desc, r.started_at desc;
$$;
revoke execute on function public.live_sesh_rooms() from public, anon;
grant execute on function public.live_sesh_rooms() to authenticated;

-- Live updates (Supabase Realtime) for comments, 👍 counts, pins and room changes.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    begin alter publication supabase_realtime add table public.room_comments; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.room_pins; exception when duplicate_object then null; end;
    begin alter publication supabase_realtime add table public.sesh_rooms; exception when duplicate_object then null; end;
  end if;
end $$;

-- Clip videos live in a private storage bucket. Each person uploads into their own folder;
-- the host and the clipper can watch pending clips, and posted clips are watchable by anyone signed in.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('room-clips', 'room-clips', false, 15728640, array['video/webm', 'video/mp4'])
    on conflict (id) do nothing;

    execute $p$drop policy if exists "Upload your own room clips" on storage.objects$p$;
    execute $p$create policy "Upload your own room clips" on storage.objects for insert to authenticated
      with check (bucket_id = 'room-clips' and (storage.foldername(name))[1] = (select auth.uid())::text)$p$;
    execute $p$drop policy if exists "Delete your own room clip files" on storage.objects$p$;
    execute $p$create policy "Delete your own room clip files" on storage.objects for delete to authenticated
      using (bucket_id = 'room-clips' and (
        (storage.foldername(name))[1] = (select auth.uid())::text
        or exists (select 1 from public.room_clips c where c.storage_path = name and c.host_id = (select auth.uid()))
      ))$p$;
    execute $p$drop policy if exists "Watch room clips you're allowed to see" on storage.objects$p$;
    execute $p$create policy "Watch room clips you're allowed to see" on storage.objects for select to authenticated
      using (bucket_id = 'room-clips' and (
        (storage.foldername(name))[1] = (select auth.uid())::text
        or exists (select 1 from public.room_clips c where c.storage_path = name
                   and (c.status = 'posted' or c.host_id = (select auth.uid()) or public.is_staff()))
      ))$p$;
  end if;
end $$;
