-- Report review page (JT, 2026-12-30): one page, /reports, where moderators and admins read what people
-- report in live seshes and on Posts, and act on it. Nobody else can see the page's contents.
-- Run after supabase-m8-sesh-rooms.sql and supabase-m9-posts.sql. Safe to run twice.
--
-- To make someone a moderator:  update public.profiles set role = 'moderator' where lower(username) = lower('their_username');
--
-- Who can do what: moderators and admins handle reports. A moderator never sees or handles a report about
-- themselves, and only an admin can warn, remove or lock out someone on the team.

-- What the team did, kept even after a post or room is gone. Only read through mod_history().
create table if not exists public.mod_actions (
  id bigint generated always as identity primary key,
  mod_id uuid references public.profiles (id) on delete set null,
  user_id uuid references public.profiles (id) on delete set null,   -- who it was about
  area text not null check (area in ('sesh', 'post', 'message', 'lockout')),
  action text not null,
  about text,                                                         -- room title, post title or message subject
  note text check (char_length(note) <= 500),
  created_at timestamptz not null default now()
);
create index if not exists mod_actions_user_idx on public.mod_actions (user_id);
alter table public.mod_actions enable row level security;
revoke all on public.mod_actions from anon, authenticated;

-- Reports: only staff read them (a moderator can't read ones about themselves), and people who send one
-- can't set who handled it or when it was sent. Only your own nudity check can report you.
drop policy if exists "Staff read room reports" on public.room_reports;
create policy "Staff read room reports" on public.room_reports for select to authenticated
  using (public.is_staff() and (reported_id is distinct from (select auth.uid())
    or exists (select 1 from public.profiles me where me.id = (select auth.uid()) and me.role = 'admin')));
drop policy if exists "People in a room can report" on public.room_reports;
create policy "People in a room can report" on public.room_reports for insert to authenticated
  with check (
    reporter_id = (select auth.uid()) and handled_at is null
    and (room_id is null or public.can_see_room(room_id))
    and ((kind = 'nudity_check') = (reported_id is not distinct from reporter_id))
  );
revoke all on public.room_reports from anon, authenticated;
grant select on public.room_reports to authenticated;
grant insert (room_id, reporter_id, reported_id, kind, reason, details) on public.room_reports to authenticated;
create index if not exists room_reports_open_idx on public.room_reports (created_at) where handled_at is null;

-- Helpers (not callable from the app) -----------------------------------------------------
-- Staff, but not a moderator looking at something about themselves.
create or replace function public.mod_can_see(about_user uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles me where me.id = auth.uid()
    and (me.role = 'admin' or (me.role = 'moderator' and about_user is distinct from me.id)));
$$;
revoke execute on function public.mod_can_see(uuid) from public, anon, authenticated;

-- Stops with a reason unless the person signed in may warn, remove, lock out or let back in this person.
create or replace function public.mod_must_be_able_to_act_on(them uuid)
returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'Only the Let''s Sesh team can do that.'; end if;
  if them is null then raise exception 'That person''s account is gone.'; end if;
  if them = auth.uid() then raise exception 'You can''t do that to yourself.'; end if;
  if public.is_staff(them) and not exists (select 1 from public.profiles me where me.id = auth.uid() and me.role = 'admin') then
    raise exception 'Only an admin can do that to someone on the team.';
  end if;
end;
$$;
revoke execute on function public.mod_must_be_able_to_act_on(uuid) from public, anon, authenticated;

-- Ends a live room whoever's hosting it.
create or replace function public.mod_end_room(room uuid)
returns void
language sql security definer set search_path = '' as $$
  update public.sesh_rooms set status = 'ended', ended_at = now() where id = room and status = 'live';
  delete from public.room_pins where room_id = room and scope = 'sesh';
$$;
revoke execute on function public.mod_end_room(uuid) from public, anon, authenticated;

-- Locks someone out of every Sesh Room and ends any they're hosting. days null = until the team lifts it,
-- which also stops them from posting (require_poster). Returns the rooms that ended.
create or replace function public.mod_lock_out(them uuid, days integer, why text)
returns uuid[]
language plpgsql security definer set search_path = '' as $$
declare
  hosted uuid[];
  r uuid;
begin
  if days is not null and days not between 1 and 365 then raise exception 'Pick how long.'; end if;
  insert into public.room_lockouts (user_id, kind, ends_at, created_by, note)
  values (them, case when days is null then 'restricted' else 'temporary' end, now() + make_interval(days => days), auth.uid(), why);
  select coalesce(array_agg(id), '{}') into hosted from public.sesh_rooms where host_id = them and status = 'live';
  foreach r in array hosted loop perform public.mod_end_room(r); end loop;
  update public.sesh_rooms set cohost_id = null where cohost_id = them and status = 'live';
  insert into public.user_notices (user_id, kind, title, body, link_label, link_href) values (
    them, 'lockout', 'Hey there!',
    case when days is null
      then 'Our team looked at a report about you, and your account can''t join Sesh Rooms or use Posts until we review it. '
      else format('Our team looked at a report about you, and you can''t join any Sesh Rooms for the next %s. ', case when days = 1 then '24 hours' else days || ' days' end)
    end || 'If you think there has been a mistake, click here to send us a message.',
    'click here', '/contact?reason=room_ban');
  return hosted;
end;
$$;
revoke execute on function public.mod_lock_out(uuid, integer, text) from public, anon, authenticated;

create or replace function public.mod_warn(them uuid, place text)
returns void
language sql security definer set search_path = '' as $$
  insert into public.user_notices (user_id, kind, title, body, link_label, link_href) values (
    them, 'warning', 'Hey there!',
    format('Our team looked at a report about you in %s. This is a friendly warning: that''s not our vibe, so please be cool. If it happens again you could lose access to parts of Let''s Sesh. If you think there has been a mistake, click here to send us a message.', place),
    'click here', '/contact?reason=room_ban');
$$;
revoke execute on function public.mod_warn(uuid, text) from public, anon, authenticated;

-- The older lockout function now follows the same rules about who may act on whom.
create or replace function public.admin_room_lockout(them uuid, days integer, why text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.mod_must_be_able_to_act_on(them);
  if days is null or days <= 0 then
    update public.room_lockouts set lifted_at = now() where user_id = them and lifted_at is null;
  else
    perform public.mod_lock_out(them, days, why);
  end if;
  insert into public.mod_actions (mod_id, user_id, area, action, note)
  values (auth.uid(), them, 'lockout', case when coalesce(days, 0) <= 0 then 'lift' else 'lockout' end, left(why, 500));
end;
$$;
revoke execute on function public.admin_room_lockout(uuid, integer, text) from public, anon;
grant execute on function public.admin_room_lockout(uuid, integer, text) to authenticated;

-- Sesh reports ----------------------------------------------------------------------------
-- One row per person per room, however many people reported them.
create or replace function public.mod_sesh_reports()
returns table (
  report_ids bigint[], room_id uuid, room_title text, topic text, host_username text, room_live boolean, room_private boolean,
  person_id uuid, username text, display_name text, avatar_path text, is_host boolean, is_team boolean,
  reporters integer, items jsonb, comments jsonb, locked_until timestamptz, locked boolean, past_actions integer, host_bans integer, latest timestamptz
)
language sql stable security definer set search_path = '' as $$
  with g as (
    select r.room_id, r.reported_id, array_agg(r.id order by r.id) as ids, count(distinct r.reporter_id)::integer as reporters,
      max(r.created_at) as latest,
      jsonb_agg(jsonb_build_object('reason', r.reason, 'details', r.details, 'kind', r.kind, 'by', by_p.username, 'at', r.created_at) order by r.created_at desc) as items
    from public.room_reports r left join public.profiles by_p on by_p.id = r.reporter_id
    where r.handled_at is null and public.mod_can_see(r.reported_id)
    group by r.room_id, r.reported_id
  )
  select g.ids, g.room_id, s.title, t.name, h.username, coalesce(s.status = 'live' and s.ends_at > now(), false), coalesce(s.is_private, true),
    p.id, p.username, p.display_name, a.image_path, coalesce(s.host_id = p.id, false), coalesce(p.role <> 'member', false),
    g.reporters, g.items,
    (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'body', c.body, 'at', c.created_at) order by c.created_at), '[]')
     from (select * from public.room_comments c where c.room_id = g.room_id and c.user_id = g.reported_id
           order by c.created_at desc limit 10) c),
    l.until, coalesce(l.n, 0) > 0,
    (select count(*)::integer from public.mod_actions m where m.user_id = p.id and m.action in ('warn', 'remove', 'lockout', 'delete_warn', 'delete_restrict')),
    (select count(distinct b.host_id)::integer from public.host_bans b where b.banned_id = p.id and b.lifted_at is null and b.created_at > now() - interval '30 days'),
    g.latest
  from g
  left join public.sesh_rooms s on s.id = g.room_id
  left join public.room_topics t on t.id = s.topic_id
  left join public.profiles h on h.id = s.host_id
  left join public.profiles p on p.id = g.reported_id
  left join public.avatars a on a.id = p.avatar_id
  left join lateral (
    select count(*) as n, case when bool_or(k.ends_at is null) then null else max(k.ends_at) end as until
    from public.room_lockouts k where k.user_id = p.id and k.lifted_at is null and (k.ends_at is null or k.ends_at > now())
  ) l on true
  -- Live rooms first, then the most reported.
  order by coalesce(s.status = 'live' and s.ends_at > now(), false) desc, g.reporters desc, g.latest desc
  limit 100;
$$;
revoke execute on function public.mod_sesh_reports() from public, anon;
grant execute on function public.mod_sesh_reports() to authenticated;

-- how: 'dismiss', 'warn', 'remove' (from that live sesh), 'end_room', or 'lockout' (days null = until lifted).
-- Settles only the reports that were on screen. Returns the person and any rooms that ended, so the app can
-- take them off the video too.
create or replace function public.settle_sesh_report(reports bigint[], how text, days integer default null, note text default null)
returns table (person uuid, room uuid, ended uuid[])
language plpgsql security definer set search_path = '' as $$
declare
  them uuid;
  in_room uuid;
  s public.sesh_rooms;
  closed uuid[] := '{}';
begin
  if not public.is_staff() then raise exception 'Only the Let''s Sesh team can do that.'; end if;
  -- Held until we're done, so two moderators can't both act on the same report.
  perform 1 from public.room_reports r where r.id = any (reports) and r.handled_at is null order by r.id for update;
  if not found then raise exception 'Someone on the team already took care of this one.'; end if;
  if (select count(distinct (r.reported_id, r.room_id)) from public.room_reports r where r.id = any (reports) and r.handled_at is null) > 1 then
    raise exception 'Handle one person at a time.';
  end if;
  select r.reported_id, r.room_id into them, in_room from public.room_reports r where r.id = any (reports) and r.handled_at is null limit 1;
  if not public.mod_can_see(them) then raise exception 'Someone else on the team has to look at reports about you.'; end if;
  select * into s from public.sesh_rooms where id = in_room;

  if how = 'dismiss' then
    null;
  elsif how = 'warn' then
    perform public.mod_must_be_able_to_act_on(them);
    perform public.mod_warn(them, coalesce(format('the Sesh Room "%s"', s.title), 'a Sesh Room'));
  elsif how in ('remove', 'end_room') then
    if s.id is null or s.status <> 'live' then raise exception 'That sesh already ended.'; end if;
    if how = 'end_room' then
      if s.host_id <> auth.uid() then perform public.mod_must_be_able_to_act_on(s.host_id); end if;
      perform public.mod_end_room(s.id);
      closed := array[s.id];
    else
      perform public.mod_must_be_able_to_act_on(them);
      if them = s.host_id then raise exception 'They''re the host, so end the sesh instead.'; end if;
      insert into public.room_kicks (room_id, user_id, kicked_by) values (s.id, them, auth.uid()) on conflict do nothing;
      delete from public.room_invites i where i.room_id = s.id and i.user_id = them;
      update public.sesh_rooms set cohost_id = null where id = s.id and cohost_id = them;
    end if;
  elsif how = 'lockout' then
    perform public.mod_must_be_able_to_act_on(them);
    closed := public.mod_lock_out(them, days, left(note, 500));
  else
    raise exception 'Pick what to do.';
  end if;

  update public.room_reports r set handled_at = now() where r.id = any (reports) and r.handled_at is null;
  insert into public.mod_actions (mod_id, user_id, area, action, about, note)
  values (auth.uid(), them, 'sesh', how, s.title, nullif(btrim(left(note, 500)), ''));
  return query select them, in_room, closed;
end;
$$;
revoke execute on function public.settle_sesh_report(bigint[], text, integer, text) from public, anon;
grant execute on function public.settle_sesh_report(bigint[], text, integer, text) to authenticated;

-- Post and comment reports ----------------------------------------------------------------
create or replace function public.reported_posts()
returns table (post_id bigint, comment_id bigint, title text, body text, username text, reasons text[], notes text[], reports integer, hidden boolean)
language sql stable security definer set search_path = '' as $$
  select r.post_id, r.comment_id, p.title, coalesce(c.body, p.body), pr.username,
         array_agg(distinct r.reason), array_remove(array_agg(r.other_text), null), count(*)::integer,
         case when r.comment_id is null then p.hidden_at is not null else c.hidden_at is not null end
  from public.post_reports r
  join public.posts p on p.id = r.post_id
  left join public.post_comments c on c.id = r.comment_id
  join public.profiles pr on pr.id = coalesce(c.user_id, p.user_id)
  where r.handled_at is null and public.mod_can_see(pr.id)
  group by r.post_id, r.comment_id, p.title, p.body, c.body, pr.username, p.hidden_at, c.hidden_at
  order by count(*) desc, min(r.created_at);
$$;
revoke execute on function public.reported_posts() from public, anon;
grant execute on function public.reported_posts() to authenticated;

-- how: 'keep', 'delete', 'delete_warn' or 'delete_restrict' (no Posts or Sesh Rooms until the team lifts it).
-- Returns the deleted post's files and any rooms that ended.
create or replace function public.settle_post_report(post bigint, on_comment bigint, how text, note text default null)
returns table (person uuid, files text[], ended uuid[])
language plpgsql security definer set search_path = '' as $$
declare
  them uuid;
  post_title text;
  gone text[] := '{}';
  closed uuid[] := '{}';
begin
  if not public.is_staff() then raise exception 'Only the Let''s Sesh team can do that.'; end if;
  perform 1 from public.post_reports r where r.post_id = post and r.comment_id is not distinct from on_comment and r.handled_at is null for update;
  if not found then raise exception 'Someone on the team already took care of this one.'; end if;
  select coalesce(c.user_id, p.user_id), p.title into them, post_title
  from public.posts p left join public.post_comments c on c.id = on_comment and c.post_id = p.id where p.id = post;
  if not public.mod_can_see(them) then raise exception 'Someone else on the team has to look at reports about you.'; end if;

  if how = 'keep' then
    if on_comment is null then
      update public.posts set hidden_at = null, cleared_at = now() where id = post;
    else
      update public.post_comments set hidden_at = null, cleared_at = now() where id = on_comment;
    end if;
    update public.post_reports r set handled_at = now()
      where r.post_id = post and r.comment_id is not distinct from on_comment and r.handled_at is null;
  elsif how in ('delete', 'delete_warn', 'delete_restrict') then
    if how <> 'delete' then perform public.mod_must_be_able_to_act_on(them); end if;
    -- Deleting takes its reports along with it.
    if on_comment is null then gone := public.delete_post(post); else perform public.delete_post_comment(on_comment); end if;
    if how = 'delete_warn' then
      perform public.mod_warn(them, format('Posts ("%s")', post_title));
    elsif how = 'delete_restrict' then
      closed := public.mod_lock_out(them, null, left(note, 500));
    end if;
  else
    raise exception 'Pick what to do.';
  end if;
  insert into public.mod_actions (mod_id, user_id, area, action, about, note)
  values (auth.uid(), them, 'post', how, post_title, nullif(btrim(left(note, 500)), ''));
  return query select them, gone, closed;
end;
$$;
revoke execute on function public.settle_post_report(bigint, bigint, text, text) from public, anon;
grant execute on function public.settle_post_report(bigint, bigint, text, text) to authenticated;

-- The old page's "Keep it" goes through the same rules and gets written down too.
create or replace function public.keep_reported(post bigint, on_comment bigint default null)
returns void
language sql security definer set search_path = '' as $$
  select public.settle_post_report(post, on_comment, 'keep');
$$;
revoke execute on function public.keep_reported(bigint, bigint) from public, anon;
grant execute on function public.keep_reported(bigint, bigint) to authenticated;

-- "Report a problem" and "Banned from a Sesh Room" messages from Contact Us -------------------
create or replace function public.mod_messages()
returns table (id bigint, person_id uuid, username text, reason text, subject text, body text, created_at timestamptz, locked boolean)
language sql stable security definer set search_path = '' as $$
  select m.id, m.user_id, p.username, m.reason, m.subject, m.body, m.created_at, coalesce(public.room_locked_out(m.user_id), false)
  from public.contact_messages m left join public.profiles p on p.id = m.user_id
  where m.handled_at is null and m.reason in ('Banned from a Sesh Room', 'Report a problem') and public.mod_can_see(m.user_id)
  order by m.created_at limit 100;
$$;
revoke execute on function public.mod_messages() from public, anon;
grant execute on function public.mod_messages() to authenticated;

create or replace function public.settle_message(message bigint)
returns void
language plpgsql security definer set search_path = '' as $$
declare m public.contact_messages;
begin
  if not public.is_staff() then raise exception 'Only the Let''s Sesh team can do that.'; end if;
  select * into m from public.contact_messages where id = message and handled_at is null for update;
  if not found then raise exception 'Someone on the team already took care of this one.'; end if;
  if not public.mod_can_see(m.user_id) then raise exception 'Someone else on the team has to look at your own message.'; end if;
  update public.contact_messages set handled_at = now() where id = message;
  insert into public.mod_actions (mod_id, user_id, area, action, about) values (auth.uid(), m.user_id, 'message', 'done', m.subject);
end;
$$;
revoke execute on function public.settle_message(bigint) from public, anon;
grant execute on function public.settle_message(bigint) to authenticated;

-- Who's locked out right now, and letting them back in ---------------------------------------
create or replace function public.mod_lockouts()
returns table (person_id uuid, username text, ends_at timestamptz, no_posts boolean, started_at timestamptz, set_by text, note text)
language sql stable security definer set search_path = '' as $$
  select l.user_id, p.username, case when bool_or(l.ends_at is null) then null else max(l.ends_at) end, bool_or(l.kind = 'restricted'),
    min(l.starts_at), (array_agg(b.username order by l.id desc))[1], (array_agg(l.note order by l.id desc))[1]
  from public.room_lockouts l
  join public.profiles p on p.id = l.user_id
  left join public.profiles b on b.id = l.created_by
  where l.lifted_at is null and (l.ends_at is null or l.ends_at > now()) and public.mod_can_see(l.user_id)
  group by l.user_id, p.username order by min(l.starts_at) desc;
$$;
revoke execute on function public.mod_lockouts() from public, anon;
grant execute on function public.mod_lockouts() to authenticated;

create or replace function public.lift_lockout(them uuid, note text default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.mod_must_be_able_to_act_on(them);
  update public.room_lockouts set lifted_at = now() where user_id = them and lifted_at is null and (ends_at is null or ends_at > now());
  if not found then raise exception 'They''re not locked out anymore.'; end if;
  insert into public.user_notices (user_id, kind, title, body) values
    (them, 'lockout_lifted', 'Welcome back!', 'Our team took another look, and you can join Sesh Rooms again. Be cool, and have a good sesh.');
  insert into public.mod_actions (mod_id, user_id, area, action, note)
  values (auth.uid(), them, 'lockout', 'lift', nullif(btrim(left(note, 500)), ''));
end;
$$;
revoke execute on function public.lift_lockout(uuid, text) from public, anon;
grant execute on function public.lift_lockout(uuid, text) to authenticated;

-- What the team has done lately.
create or replace function public.mod_history()
returns table (id bigint, moderator text, username text, area text, action text, about text, note text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.id, w.username, p.username, m.area, m.action, m.about, m.note, m.created_at
  from public.mod_actions m
  left join public.profiles w on w.id = m.mod_id
  left join public.profiles p on p.id = m.user_id
  where public.is_staff() and public.mod_can_see(m.user_id)
  order by m.id desc limit 50;
$$;
revoke execute on function public.mod_history() from public, anon;
grant execute on function public.mod_history() to authenticated;

-- For the menu: how many things are waiting. Null for everyone who isn't staff, so the link doesn't show.
create or replace function public.mod_open_count()
returns integer
language sql stable security definer set search_path = '' as $$
  select case when public.is_staff() then (
    (select count(*) from (select 1 from public.room_reports r where r.handled_at is null and public.mod_can_see(r.reported_id) group by r.room_id, r.reported_id) x)
    + (select count(*) from public.reported_posts())
    + (select count(*) from public.mod_messages())
  )::integer end;
$$;
revoke execute on function public.mod_open_count() from public, anon;
grant execute on function public.mod_open_count() to authenticated;

notify pgrst, 'reload schema';
