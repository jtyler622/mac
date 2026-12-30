-- Personal invite links (JT, 2026-12-30): each member has one link with their real name on it. New accounts need
-- one (email and Google), and the person who shared it earns 42 Joint Points once the new account is confirmed.
-- Visitors can also look at the Live Sesh page: the schedule, and how many rooms are live by topic.
-- Run AFTER the code is live and after supabase-m10-sesh-schedule.sql. Safe to run twice.
-- Changing it later (Table Editor -> invite_settings): points = Joint Points per friend, invite_only = false lets
-- anyone make an account again.
-- Works before or after supabase-m10-open-seshes.sql. Re-running supabase-m9-comment-points-v2.sql takes invite points
-- back out of the count: run this again after that one.

create table if not exists public.invite_settings (
  id boolean primary key default true check (id),
  invite_only boolean not null default true,
  points integer not null default 42 check (points between 0 and 1000)
);
insert into public.invite_settings (id) values (true) on conflict do nothing;
alter table public.invite_settings enable row level security;
revoke all on public.invite_settings from anon, authenticated;

create table if not exists public.invite_links (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  code text not null unique,
  real_name text not null check (char_length(real_name) between 2 and 40),
  created_at timestamptz not null default now()
);
alter table public.invite_links enable row level security;
revoke all on public.invite_links from anon, authenticated;

-- Who joined with whose link. Points count once joined_at is set (email confirmed, or Google sign-up finished).
create table if not exists public.invite_signups (
  id bigint generated always as identity primary key,
  inviter_id uuid not null references public.profiles (id) on delete cascade,
  new_user_id uuid unique references public.profiles (id) on delete set null,
  points integer not null,
  created_at timestamptz not null default now(),
  joined_at timestamptz
);
create index if not exists invite_signups_inviter_idx on public.invite_signups (inviter_id) where joined_at is not null;
alter table public.invite_signups enable row level security;
revoke all on public.invite_signups from anon, authenticated;

-- "ab cd-1234" and "AB CD1234" are the same code.
create or replace function public.clean_invite_code(code text)
returns text language sql immutable set search_path = '' as $$
  select upper(regexp_replace(coalesce(code, ''), '[^A-Za-z0-9]', '', 'g'));
$$;
revoke execute on function public.clean_invite_code(text) from public, anon, authenticated;

-- For the invite page and sign-up: is an invite needed, and whose is this one? (null name = no such code)
create or replace function public.check_invite(invite text)
returns table (needed boolean, inviter_name text)
language sql stable security definer set search_path = '' as $$
  select s.invite_only, (select l.real_name from public.invite_links l where l.code = public.clean_invite_code(invite))
  from public.invite_settings s;
$$;
revoke execute on function public.check_invite(text) from public;
grant execute on function public.check_invite(text) to anon, authenticated;

-- Your own link. code is null until you've said which name to put on it.
drop function if exists public.my_invite(); -- the invite bonus file gives it more columns
create function public.my_invite()
returns table (code text, real_name text, joined integer, points integer)
language sql stable security definer set search_path = '' as $$
  select l.code, coalesce(l.real_name, p.display_name),
         (select count(*) from public.invite_signups i where i.inviter_id = p.id and i.joined_at is not null)::integer,
         (select s.points from public.invite_settings s)
  from public.profiles p left join public.invite_links l on l.user_id = p.id
  where p.id = auth.uid();
$$;
revoke execute on function public.my_invite() from public, anon;
grant execute on function public.my_invite() to authenticated;

-- Makes your link, or changes the name on it. The code stays the same.
create or replace function public.save_my_invite(name text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  clean text := regexp_replace(trim(coalesce(name, '')), '\s+', ' ', 'g');
  -- No vowels, 0, 1, C or T, so a code never spells anything.
  letters constant text := '23456789BDFGHJKLMNPQRSVWXYZ';
  bytes bytea;
  fresh text;
  result text;
begin
  if me is null or not exists (select 1 from public.profiles p where p.id = me) then raise exception 'Sign in first.'; end if;
  if char_length(clean) not between 2 and 40 then raise exception 'Enter your name (2 to 40 letters).'; end if;
  -- The name shows in messages and link previews, so it can't hold a web address or symbols.
  if clean ~ '[0-9<>@/\\:_#*|~{}\[\]]' or clean ~* '\.[a-z]{2,}' then raise exception 'Use your real name: letters only, please.'; end if;
  if public.text_has_slur(clean) then raise exception 'That name has words that aren''t allowed.'; end if;
  update public.invite_links l set real_name = clean where l.user_id = me returning l.code into result;
  if result is not null then return result; end if;
  loop
    bytes := uuid_send(gen_random_uuid()) || uuid_send(gen_random_uuid());
    select string_agg(substr(letters, 1 + get_byte(bytes, b) % 27, 1), '' order by b) into fresh
    from unnest(array[0, 1, 2, 3, 4, 5, 16, 17]) b;
    begin
      insert into public.invite_links (user_id, code, real_name) values (me, fresh, clean)
      on conflict (user_id) do update set real_name = excluded.real_name
      returning invite_links.code into result;
      return result;
    exception when unique_violation then null; -- that code is taken: try another
    end;
  end loop;
end $$;
revoke execute on function public.save_my_invite(text) from public, anon;
grant execute on function public.save_my_invite(text) to authenticated;

-- ---------- Making an account ----------

-- Notes whose link a new account used. Stops the sign-up if an invite is needed and there isn't a real one.
create or replace function public.use_invite(new_user uuid, invite text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  s public.invite_settings;
  inviter uuid;
begin
  select * into s from public.invite_settings;
  select l.user_id into inviter from public.invite_links l where l.code = public.clean_invite_code(invite) and l.user_id <> new_user;
  if inviter is null then
    if s.invite_only then raise exception 'invite_needed'; end if;
    return;
  end if;
  insert into public.invite_signups (inviter_id, new_user_id, points) values (inviter, new_user, s.points)
  on conflict (new_user_id) do nothing;
end $$;
revoke execute on function public.use_invite(uuid, text) from public, anon, authenticated;

-- The new account is real: the inviter's points count, they hear about it, and a friend request is waiting for them.
create or replace function public.settle_invite(new_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.invite_signups;
  who text;
begin
  update public.invite_signups set joined_at = now() where new_user_id = new_user and joined_at is null returning * into i;
  if i.id is null then return; end if;
  -- The extras never get in the way of someone confirming their email.
  begin
    insert into public.friendships (requester_id, addressee_id) values (new_user, i.inviter_id) on conflict do nothing;
    select p.display_name into who from public.profiles p where p.id = new_user;
    insert into public.user_notices (user_id, kind, title, body, link_label, link_href)
    values (i.inviter_id, 'invite_joined', who || ' joined with your invite!',
      'You earned ' || i.points || ' Joint Points. Their friend request is in the friends list, bottom right.', null, null);
  exception when others then
    raise warning 'settle_invite extras failed: %', sqlerrm;
  end;
end $$;
revoke execute on function public.settle_invite(uuid) from public, anon, authenticated;

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Email sign-ups send username, display name and birthday; Google sign-ups don't (yet).
  if new.raw_user_meta_data ->> 'birthday' is null or new.raw_user_meta_data ->> 'username' is null then
    return new;
  end if;
  insert into public.profiles (id, username, display_name, birthday)
  values (
    new.id,
    new.raw_user_meta_data ->> 'username',
    new.raw_user_meta_data ->> 'display_name',
    (new.raw_user_meta_data ->> 'birthday')::date
  );
  -- Demo and team accounts are added from the SQL editor (postgres) and need no invite. Everyone else does.
  if session_user <> 'postgres' then
    perform public.use_invite(new.id, new.raw_user_meta_data ->> 'invite_code');
    if new.email_confirmed_at is not null then perform public.settle_invite(new.id); end if;
  end if;
  return new;
end;
$$;

create or replace function public.handle_email_confirmed() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform public.settle_invite(new.id);
  return new;
end $$;
revoke execute on function public.handle_email_confirmed() from public, anon, authenticated;
drop trigger if exists on_auth_user_confirmed on auth.users;
create trigger on_auth_user_confirmed
  after update of email_confirmed_at on auth.users
  for each row when (old.email_confirmed_at is null and new.email_confirmed_at is not null)
  execute function public.handle_email_confirmed();

-- /welcome (Google sign-ups): now takes the invite code too.
drop function if exists public.finish_sign_up(text, text, date);
create or replace function public.finish_sign_up(name text, handle text, born date, invite text default null)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.profiles p where p.id = me) then return 'exists'; end if;
  if born is null or born > (current_date - interval '21 years')::date then return 'under_21'; end if;
  if handle !~ '^[A-Za-z0-9_.]{3,24}$' or char_length(trim(name)) not between 1 and 60 then
    raise exception 'bad name or username';
  end if;
  if exists (select 1 from public.profiles p where lower(p.username) = lower(handle)) then return 'taken'; end if;
  insert into public.profiles (id, username, display_name, birthday) values (me, handle, trim(name), born);
  perform public.use_invite(me, invite); -- raises 'invite_needed', which undoes the profile
  -- An email account that hasn't confirmed yet settles when it does.
  if exists (select 1 from auth.users u where u.id = me and u.email_confirmed_at is not null) then
    perform public.settle_invite(me);
  end if;
  return 'ok';
exception when unique_violation then
  return 'taken';
end $$;
revoke all on function public.finish_sign_up(text, text, date, text) from public, anon;
grant execute on function public.finish_sign_up(text, text, date, text) to authenticated;

-- ---------- Joint Points ----------

-- Same as before (the one place that counts earned points), plus friends who joined with your link.
create or replace function public.points_earned(profile_id uuid)
returns integer
language sql stable security definer set search_path = '' as $$
  select (
    (select count(*) from public.strain_logs l where l.user_id = profile_id)
    + (select count(*) from public.joint_points jp join public.strain_logs l on l.id = jp.log_id
        where l.user_id = profile_id and jp.giver_id <> profile_id)
    + (select count(*) from public.post_votes v join public.posts p on p.id = v.post_id
        where p.user_id = profile_id and v.user_id <> profile_id and v.vote = 1)
    + (select count(*) from public.room_comment_likes k join public.room_comments c on c.id = k.comment_id
        where c.user_id = profile_id and k.user_id <> profile_id
          and k.created_at >= timestamptz '2026-12-27 05:52:39+00')
    + (select coalesce(sum(d.points), 0) from public.room_duck_catches d where d.user_id = profile_id)
    + (select coalesce(sum(x.bonus), 0) from public.room_extensions x where x.user_id = profile_id)
    + (select coalesce(sum(i.points), 0) from public.invite_signups i where i.inviter_id = profile_id and i.joined_at is not null)
  )::integer;
$$;
revoke execute on function public.points_earned(uuid) from public, anon, authenticated;

-- ---------- Visitors on the Live Sesh page ----------

-- Visitors have their own two functions, so this file and supabase-m10-open-seshes.sql can run in either order.
-- to_jsonb reads is_private if the open seshes file has added it; until then every room is private.

-- Visitors see each live room's topic and how busy it is, never the name, the host or the video.
drop function if exists public.visitor_live_rooms();
create function public.visitor_live_rooms()
returns table (topic_id smallint, topic text, on_camera integer, watching integer, is_private boolean)
language sql stable security definer set search_path = '' as $$
  select r.topic_id, t.name, r.on_camera, r.watching, coalesce((to_jsonb(r) ->> 'is_private')::boolean, true)
  from public.sesh_rooms r join public.room_topics t on t.id = r.topic_id
  where r.status = 'live' and r.ends_at > now() and r.heartbeat_at > now() - interval '2 minutes'
  order by (r.on_camera * 2 + r.watching) desc, r.started_at desc
  limit 24;
$$;
revoke execute on function public.visitor_live_rooms() from public;
grant execute on function public.visitor_live_rooms() to anon, authenticated;

-- The schedule, for visitors. Members keep using upcoming_seshes.
drop function if exists public.visitor_upcoming_seshes(smallint);
create function public.visitor_upcoming_seshes(topic smallint default null)
returns table (
  id uuid, title text, topic_id smallint, topic text, host_username text, host_avatar text,
  starts_at timestamptz, is_mine boolean, is_friend boolean, interested integer, im_in boolean, is_private boolean
)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, s.topic_id, t.name, p.username, a.image_path, s.starts_at, false, false,
         (select count(*) from public.sesh_schedule_interest i where i.schedule_id = s.id)::integer, false,
         coalesce((to_jsonb(s) ->> 'is_private')::boolean, true)
  from public.sesh_schedule s
  join public.room_topics t on t.id = s.topic_id
  join public.profiles p on p.id = s.host_id
  left join public.avatars a on a.id = p.avatar_id
  where s.canceled_at is null
    and s.starts_at > now() - interval '1 hour' and s.starts_at < now() + interval '30 days'
    and (visitor_upcoming_seshes.topic is null or s.topic_id = visitor_upcoming_seshes.topic)
  order by s.starts_at
  limit 60;
$$;
revoke execute on function public.visitor_upcoming_seshes(smallint) from public;
grant execute on function public.visitor_upcoming_seshes(smallint) to anon, authenticated;

notify pgrst, 'reload schema';
