-- Dougy gives Joint Points (JT, 2026-12-30). When the person he's with isn't giving any out, he likes a post or a strain
-- log on their page himself. Now and then he also surprises the person he's with. The points are his own: they cost
-- nobody anything and never show in a member's name.
-- Run after supabase-m22-picked-for-you.sql. Safe to run twice. If an older points file is ever run again, run this one
-- again after it.
--
-- What keeps it fair, all checked here and not in the browser:
--   * Each post or log gets at most one point from Dougy, ever.
--   * He gives at most 3 a day while with one person, at least 10 minutes apart, and one a day from them to the same writer.
--   * One writer gets at most 3 a day from every Dougy together, so extra accounts don't help.
--   * He gives at most 200 a day on the whole site, and nothing in an account's first day.
--   * He never likes the posts of the person he's with, or the Let's Sesh team's own.
--   * A surprise is at most one a day, on days picked by the calendar, so reloading the page changes nothing.
-- To change the numbers: Supabase > Table Editor > buddy_settings. Untick gives_points to stop him.

create table if not exists public.buddy_settings (
  id boolean primary key default true check (id),
  gives_points boolean not null default true,
  likes_per_day integer not null default 3 check (likes_per_day between 0 and 50),
  per_writer_per_day integer not null default 3 check (per_writer_per_day between 0 and 50),
  site_per_day integer not null default 200 check (site_per_day between 0 and 100000),
  minutes_between integer not null default 10 check (minutes_between between 0 and 1440),
  surprise_points integer not null default 2 check (surprise_points between 0 and 50),
  surprise_every_days integer not null default 3 check (surprise_every_days between 1 and 365)   -- about one day in this many
);
insert into public.buddy_settings (id) values (true) on conflict do nothing;
alter table public.buddy_settings enable row level security;
revoke all on public.buddy_settings from anon, authenticated;

create table if not exists public.buddy_gifts (
  id bigint generated always as identity primary key,
  to_user uuid not null references public.profiles (id) on delete cascade,
  with_user uuid references public.profiles (id) on delete set null,   -- who Dougy was with; members can't read this
  log_id bigint unique references public.strain_logs (id) on delete cascade,
  post_id bigint unique references public.posts (id) on delete cascade,
  points integer not null default 1 check (points > 0),
  created_at timestamptz not null default now(),
  check (log_id is null or post_id is null)                            -- neither = a surprise
);
create index if not exists buddy_gifts_to_idx on public.buddy_gifts (to_user, created_at desc);
create index if not exists buddy_gifts_with_idx on public.buddy_gifts (with_user, created_at desc);
create index if not exists buddy_gifts_new_idx on public.buddy_gifts (created_at desc);
alter table public.buddy_gifts enable row level security;
revoke all on public.buddy_gifts from anon, authenticated;
grant select (id, to_user, log_id, post_id, points, created_at) on public.buddy_gifts to authenticated;
drop policy if exists "Members see Dougy's likes and their own surprises" on public.buddy_gifts;
create policy "Members see Dougy's likes and their own surprises" on public.buddy_gifts
  for select to authenticated using (log_id is not null or post_id is not null or to_user = (select auth.uid()));

-- Dougy likes one of the logs or posts on the page. Returns which one, or nothing when it isn't his turn.
create or replace function public.buddy_give(logs bigint[] default '{}', posts bigint[] default '{}')
returns table (kind text, id bigint)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  s public.buddy_settings;
  day timestamptz := now() - interval '24 hours';
  pick record;
begin
  select * into s from public.buddy_settings;
  if me is null or s.gives_points is not true then return; end if;
  if not exists (select 1 from public.profiles p where p.id = me and not p.is_demo and p.created_at < day) then return; end if;
  -- Only when they aren't giving points themselves.
  if exists (select 1 from public.joint_points j where j.giver_id = me and j.created_at > now() - interval '1 hour')
     or exists (select 1 from public.post_votes v where v.user_id = me and v.vote = 1 and v.created_at > now() - interval '1 hour') then
    return;
  end if;
  -- One gift at a time on the whole site, so no limit can be slipped past by asking twice at once.
  perform pg_advisory_xact_lock(hashtextextended('buddy_gifts', 180));
  if (select count(*) from public.buddy_gifts g where g.with_user = me and g.created_at > day and num_nonnulls(g.log_id, g.post_id) = 1) >= s.likes_per_day
     or exists (select 1 from public.buddy_gifts g where g.with_user = me and num_nonnulls(g.log_id, g.post_id) = 1
                and g.created_at > now() - make_interval(mins => s.minutes_between))
     or (select count(*) from public.buddy_gifts g where g.created_at > day) >= s.site_per_day then
    return;
  end if;

  select c.* into pick
  from (
    select 'log' as kind, l.id, l.user_id,
      (select count(*) from public.joint_points j where j.log_id = l.id) as liked
    from public.strain_logs l
    where l.id = any (logs[1:60]) and l.created_at > now() - interval '30 days'
      and not exists (select 1 from public.buddy_gifts g where g.log_id = l.id)
      and not exists (select 1 from public.joint_points j where j.log_id = l.id and j.giver_id = me)
    union all
    select 'post', p.id, p.user_id,
      (select count(*) from public.post_votes v where v.post_id = p.id and v.vote = 1)
    from public.posts p
    where p.id = any (posts[1:60]) and p.created_at > now() - interval '30 days' and p.hidden_at is null
      and not exists (select 1 from public.buddy_gifts g where g.post_id = p.id)
      -- Liked or disliked already: they've had their say.
      and not exists (select 1 from public.post_votes v where v.post_id = p.id and v.user_id = me)
  ) c
  join public.profiles w on w.id = c.user_id and not w.is_demo
  where c.user_id <> me
    and not exists (select 1 from public.buddy_gifts g where g.with_user = me and g.to_user = c.user_id and g.created_at > day and num_nonnulls(g.log_id, g.post_id) = 1)
    and (select count(*) from public.buddy_gifts g where g.to_user = c.user_id and g.created_at > day and num_nonnulls(g.log_id, g.post_id) = 1) < s.per_writer_per_day
  -- The ones nobody has liked yet come first.
  order by c.liked, random()
  limit 1;
  if pick.id is null then return; end if;

  insert into public.buddy_gifts (to_user, with_user, log_id, post_id)
  values (pick.user_id, me, case when pick.kind = 'log' then pick.id end, case when pick.kind = 'post' then pick.id end);
  return query select pick.kind, pick.id;
end;
$$;
revoke execute on function public.buddy_give(bigint[], bigint[]) from public, anon, authenticated;
grant execute on function public.buddy_give(bigint[], bigint[]) to authenticated;

-- Now and then, a couple of points for the person he's with. Returns how many (0 on most days).
create or replace function public.buddy_surprise()
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  s public.buddy_settings;
begin
  select * into s from public.buddy_settings;
  if me is null or s.gives_points is not true or s.surprise_points = 0 then return 0; end if;
  if not exists (select 1 from public.profiles p where p.id = me and not p.is_demo and p.created_at < now() - interval '24 hours') then return 0; end if;
  -- The day decides, not the visit.
  if mod(abs(hashtextextended(me::text || current_date::text, 180) % 1000000), s.surprise_every_days) <> 0 then return 0; end if;
  perform pg_advisory_xact_lock(hashtextextended('buddy_gifts', 180));
  if exists (select 1 from public.buddy_gifts g where g.to_user = me and g.log_id is null and g.post_id is null and g.created_at > now() - interval '24 hours')
     or (select count(*) from public.buddy_gifts g where g.created_at > now() - interval '24 hours') >= s.site_per_day then
    return 0;
  end if;
  insert into public.buddy_gifts (to_user, with_user, points) values (me, me, s.surprise_points);
  return s.surprise_points;
end;
$$;
revoke execute on function public.buddy_surprise() from public, anon, authenticated;
grant execute on function public.buddy_surprise() to authenticated;

-- Same as before (the one place that counts earned points), plus Dougy's.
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
    + (select coalesce(sum(b.points), 0) from public.invite_bonuses b where b.inviter_id = profile_id)
    + (select coalesce(sum(g.points), 0) from public.buddy_gifts g where g.to_user = profile_id)
  )::integer;
$$;
revoke execute on function public.points_earned(uuid) from public, anon, authenticated;

-- Same feed cards as before: his like is in the count, and one column at the end says he left it.
create or replace view public.log_cards with (security_invoker = true) as
select
  l.id as log_id,
  l.user_id,
  p.username,
  p.display_name,
  a.image_path as avatar_path,
  s.id as strain_id,
  s.name as strain_name,
  l.logged_on,
  l.created_at,
  l.type,
  l.brand,
  l.dispensary_name,
  l.dispensary_city,
  l.dispensary_state,
  l.hearts,
  l.notes,
  l.smells,
  coalesce((select array_agg(lt.terpene_id::integer order by lt.terpene_id) from public.log_tags lt
            where lt.log_id = l.id and lt.kind = 'terpene'), '{}') as terpene_ids,
  coalesce((select array_agg(t.name order by t.id) from public.log_tags lt join public.terpenes t on t.id = lt.terpene_id
            where lt.log_id = l.id and lt.kind = 'terpene'), '{}') as terpenes,
  coalesce((select array_agg(e.name order by e.id) from public.log_tags lt join public.effects e on e.id = lt.effect_id
            where lt.log_id = l.id and lt.kind = 'effect'), '{}') as effects,
  coalesce((select array_agg(x.name order by x.id) from public.log_tags lt join public.activities x on x.id = lt.activity_id
            where lt.log_id = l.id and lt.kind = 'activity'), '{}') as activities,
  ((select count(*) from public.joint_points jp where jp.log_id = l.id)
    + (select count(*) from public.buddy_gifts g where g.log_id = l.id))::integer as joint_points,
  exists (select 1 from public.joint_points jp where jp.log_id = l.id and jp.giver_id = (select auth.uid())) as given_by_me,
  coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'color', t.color, 'percent', lt.percent)
                             order by lt.percent desc nulls last, lt.id)
            from public.log_tags lt join public.terpenes t on t.id = lt.terpene_id
            where lt.log_id = l.id and lt.kind = 'terpene'), '[]'::jsonb) as terpene_details,
  l.logged_when,
  public.high_level_of(l.user_id) as high_level,
  exists (select 1 from public.buddy_gifts g where g.log_id = l.id) as dougy
from public.strain_logs l
join public.profiles p on p.id = l.user_id
join public.strains s on s.id = l.strain_id
left join public.avatars a on a.id = p.avatar_id;
grant select on public.log_cards to authenticated;

-- Same Posts page as before, with the same two changes.
drop function if exists public.posts_page(text, text, text, bigint, text, text, integer, integer);
create function public.posts_page(
  topic_slug text default null, about_name text default null, sort_by text default 'new',
  only_post bigint default null, show text default 'all', search text default null, page_offset integer default 0, page_size integer default 18
) returns table (
  id bigint, title text, body text, topic text, topic_slug_out text, about text, about_place text,
  media_kind text, media_path text, poster_path text, alt_text text, created_at timestamptz,
  username text, avatar_path text, likes integer, dislikes integer, comments integer, my_vote smallint, mine boolean, saved boolean, hidden boolean, dougy boolean
)
language sql stable security definer set search_path = '' as $$
  with cards as (
    select p.*, t.name as topic_name, t.slug,
      ((select count(*) from public.post_votes v where v.post_id = p.id and v.vote = 1)
        + (select count(*) from public.buddy_gifts g where g.post_id = p.id))::integer as up,
      (select count(*)::integer from public.post_votes v where v.post_id = p.id and v.vote = -1) as down,
      (select count(*)::integer from public.post_comments c where c.post_id = p.id and c.hidden_at is null) as talk
    from public.posts p join public.post_topics t on t.id = p.topic_id
    where (topic_slug is null or t.slug = topic_slug)
      and (about_name is null or lower(p.about) = lower(about_name))
      and (only_post is null or p.id = only_post)
      and (show is distinct from 'mine'
           or exists (select 1 from public.topic_follows f where f.topic_id = p.topic_id and f.user_id = auth.uid()
                      and f.about in ('', lower(p.about))))
      and (show is distinct from 'saved'
           or exists (select 1 from public.post_saves x where x.post_id = p.id and x.user_id = auth.uid()))
      -- Search: every word has to show up somewhere in the post.
      and not exists (
        select 1 from unnest(string_to_array(btrim(regexp_replace(left(lower(coalesce(search, '')), 100), '\s+', ' ', 'g')), ' ')) w
        where w <> '' and position(w in lower(concat_ws(' ', p.title, p.body, p.about, p.about_place, t.name))) = 0)
      -- A hidden post is only seen by its writer and staff, on its own page.
      and (p.hidden_at is null or (only_post is not null and (p.user_id = auth.uid() or public.is_staff())))
  )
  select c.id, c.title,
    -- Cards only show the first lines; the post's own page gets everything.
    case when only_post is null then left(c.body, 400) else c.body end,
    c.topic_name, c.slug, c.about, c.about_place,
    c.media_kind, c.media_path, c.poster_path, c.alt_text, c.created_at,
    pr.username, a.image_path, c.up, c.down, c.talk,
    coalesce((select v.vote from public.post_votes v where v.post_id = c.id and v.user_id = auth.uid()), 0)::smallint,
    c.user_id is not distinct from auth.uid(),
    exists (select 1 from public.post_saves x where x.post_id = c.id and x.user_id = auth.uid()), c.hidden_at is not null,
    exists (select 1 from public.buddy_gifts g where g.post_id = c.id)
  from cards c
  join public.profiles pr on pr.id = c.user_id
  left join public.avatars a on a.id = pr.avatar_id
  order by
    -- Popular: likes and comments, fading as a post gets older.
    case when sort_by = 'popular'
      then (c.up - c.down + 2 * c.talk + 1) / power(extract(epoch from now() - c.created_at) / 86400.0 + 2, 1.2) end desc nulls last,
    c.created_at desc, c.id desc
  offset greatest(0, coalesce(page_offset, 0))
  limit greatest(1, least(coalesce(page_size, 18), 50));
$$;
revoke execute on function public.posts_page(text, text, text, bigint, text, text, integer, integer) from public;
grant execute on function public.posts_page(text, text, text, bigint, text, text, integer, integer) to anon, authenticated;

notify pgrst, 'reload schema';
