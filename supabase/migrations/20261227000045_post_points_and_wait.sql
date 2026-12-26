-- Posts earn Joint Points, and one post per topic every 30 minutes (JT, 2026-12-26).
-- Run after supabase-m9-posts.sql and the Sesh Rooms duck files. Safe to run twice.

do $$ begin
  if to_regclass('public.posts') is null then
    raise exception 'Run supabase-m9-posts.sql first, then run this file again.';
  end if;
  if to_regclass('public.room_duck_catches') is null then
    raise exception 'Run supabase-m8-room-duck.sql and supabase-m8-duck-schedule-and-time.sql first, then run this file again.';
  end if;
  if not exists (select 1 from information_schema.columns
                 where table_schema = 'public' and table_name = 'room_extensions' and column_name = 'bonus') then
    raise exception 'Run supabase-m8-duck-schedule-and-time.sql first, then run this file again.';
  end if;
end $$;

-- How long to wait before posting in the same topic again ----------------------------
-- To change it: Supabase > Table Editor > post_settings > minutes_between_posts. 0 turns the wait off.
create table if not exists public.post_settings (
  id boolean primary key default true check (id),
  minutes_between_posts integer not null default 30 check (minutes_between_posts between 0 and 1440)
);
insert into public.post_settings (id) values (true) on conflict do nothing;
alter table public.post_settings enable row level security;
revoke all on public.post_settings from anon, authenticated;

-- Whole minutes until you can post in this topic again; 0 = go ahead.
-- Counted from posts that are still up, so deleting a post to fix it lets you put it back right away.
create or replace function public.post_topic_wait(topic smallint)
returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(0, coalesce(ceil(extract(epoch from
      max(p.created_at) + make_interval(mins => (select minutes_between_posts from public.post_settings)) - now()) / 60), 0))::integer
  from public.posts p
  where p.user_id = auth.uid() and p.topic_id = post_topic_wait.topic;
$$;
revoke execute on function public.post_topic_wait(smallint) from public, anon;
grant execute on function public.post_topic_wait(smallint) to authenticated;

-- Same as before, plus the wait.
create or replace function public.create_post(
  topic smallint, post_title text, post_body text default null,
  about_name text default null, about_where text default null,
  kind text default null, path text default null, poster text default null, alt text default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_poster();
  t public.post_topics;
  problem text;
  new_id bigint;
  wait integer;
  clean_title text := btrim(coalesce(post_title, ''));
  clean_body text := nullif(btrim(coalesce(post_body, '')), '');
  clean_about text := nullif(regexp_replace(btrim(coalesce(about_name, '')), '\s+', ' ', 'g'), '');
  own_file text := '^' || me::text || '/[A-Za-z0-9-]+\.(jpg|mp4|webm|mov)$';
begin
  select * into t from public.post_topics where id = topic;
  if not found then raise exception 'Pick a topic for your post.'; end if;
  -- One at a time per person, so two quick taps can't both get through.
  perform pg_advisory_xact_lock(hashtextextended(me::text, 57));
  wait := public.post_topic_wait(t.id);
  if wait > 0 then
    raise exception 'Woah, Nelly! You just posted here. Try posting on a new topic and come back here in about % minute%.',
      wait, case when wait = 1 then '' else 's' end using hint = 'topic_wait';
  end if;
  if char_length(clean_title) not between 3 and 100 then raise exception 'Titles are 3 to 100 letters.'; end if;
  if char_length(clean_body) > 4000 then raise exception 'Keep your post to 4,000 letters or fewer.'; end if;
  if clean_body is null and path is null then raise exception 'Write something, or add a photo or video.'; end if;
  if (kind is null) <> (path is null) or (kind is not null and kind not in ('photo', 'video')) then
    raise exception 'That photo or video didn''t upload right. Please add it again.';
  end if;
  -- Only files from your own upload folder.
  if (path is not null and path !~ own_file) or (poster is not null and poster !~ own_file) then
    raise exception 'That photo or video didn''t upload right. Please add it again.';
  end if;
  -- Ordinary topics only take sub-topics from the list; brands and shops can be typed in.
  if t.kind = 'topic' then
    select s.name into clean_about from public.post_subtopics s where s.topic_id = t.id and lower(s.name) = lower(clean_about);
  end if;
  if clean_about is not null and char_length(clean_about) not between 2 and 80 then
    raise exception 'Brand and dispensary names are 2 to 80 letters.';
  end if;
  problem := public.post_text_problem(concat_ws(' . ', clean_title, clean_body, clean_about, about_where, alt));
  if problem is not null then raise exception '%', problem; end if;
  if (select count(*) from public.posts where user_id = me and created_at > now() - interval '1 hour') >= 10 then
    raise exception 'That''s a lot of posts this hour. Try again a little later.';
  end if;
  insert into public.posts (user_id, topic_id, about, about_place, title, body, media_kind, media_path, poster_path, alt_text)
  values (me, t.id, clean_about,
          case when t.kind = 'dispensary' and clean_about is not null then nullif(btrim(left(coalesce(about_where, ''), 80)), '') end,
          clean_title, clean_body, kind, path, poster, nullif(btrim(left(coalesce(alt, ''), 200)), ''))
  returning id into new_id;
  return new_id;
end;
$$;
revoke execute on function public.create_post(smallint, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_post(smallint, text, text, text, text, text, text, text, text) to authenticated;

-- Joint Points ------------------------------------------------------------------------
-- A thumbs up on your post earns you 1. Counted from the votes, so taking it back takes the point back.
create index if not exists post_votes_likes_idx on public.post_votes (user_id) where vote = 1;

create or replace function public.my_points()
returns table (earned integer, spent integer, balance integer)
language sql stable security definer set search_path = '' as $$
  with e as (
    select
      (select count(*)::integer from public.joint_points jp
         join public.strain_logs l on l.id = jp.log_id
        where l.user_id = auth.uid() and jp.giver_id <> auth.uid())
      + (select count(*)::integer from public.strain_logs l where l.user_id = auth.uid())
      + (select count(*)::integer from public.post_votes v
           join public.posts p on p.id = v.post_id
          where p.user_id = auth.uid() and v.user_id <> auth.uid() and v.vote = 1)
      + (select coalesce(sum(points), 0)::integer from public.room_duck_catches d where d.user_id = auth.uid())
      + (select coalesce(sum(bonus), 0)::integer from public.room_extensions x where x.user_id = auth.uid()) as n
  ),
  s as (
    select (select coalesce(sum(price), 0) from public.point_purchases where user_id = auth.uid())
         + (select coalesce(sum(price), 0) from public.room_extensions where user_id = auth.uid()) as n
  )
  select e.n, s.n::integer, (e.n - s.n)::integer from e, s;
$$;
revoke execute on function public.my_points() from public, anon;
grant execute on function public.my_points() to authenticated;

-- The profile's "Joint Points earned" and "given to others".
create or replace function public.joint_point_tally(profile_id uuid)
returns table (sent integer, received integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::integer from public.joint_points jp where jp.giver_id = profile_id)
    + (select count(*)::integer from public.post_votes v where v.user_id = profile_id and v.vote = 1),
    (select count(*)::integer from public.joint_points jp join public.strain_logs l on l.id = jp.log_id
      where l.user_id = profile_id)
    + (select count(*)::integer from public.strain_logs l where l.user_id = profile_id)
    + (select count(*)::integer from public.post_votes v join public.posts p on p.id = v.post_id
        where p.user_id = profile_id and v.vote = 1);
$$;
grant execute on function public.joint_point_tally(uuid) to authenticated;

notify pgrst, 'reload schema';
