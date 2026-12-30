-- Dougy gives Joint Points much more often (JT, 2026-12-30). Needs 20261230000180_dougy_points.sql first (the file in
-- the setup folder has both). Safe to run twice.
--
--   * He likes the posts, strain logs and comments of the person he's with, about every 4.5 minutes they're on the
--     site, at random moments: 3 a visit, a 4th once they've been on for 45 minutes and a 5th at an hour and a half.
--     When everything of theirs has a like, he saves his turn for the next thing they share.
--   * All along he also likes other members' posts and logs on the page that fit the person he's with: see buddy_match.
--   * He likes a member's first comment of the day, right when they post it.
--   * He gives them a point on a day they've looked at every page.
--
-- What keeps it fair, all checked here and not in the browser:
--   * Each post, log or comment gets at most one point from him, ever.
--   * Time on the site is counted here. A visit ends after half an hour away, and he likes at most 10 of a member's
--     own things a day, so starting over and over doesn't pay.
--   * One writer gets at most 10 more a day from everyone else's Dougy together. He likes at most 40 a day of other
--     people's things per person he's with, and gives at most 2,000 a day on the whole site.
--   * Never the Let's Sesh team's or demo accounts' things.
-- To change the numbers: Supabase > Table Editor > buddy_settings.

drop function if exists public.buddy_give(bigint[], bigint[]);
alter table public.buddy_settings
  drop column if exists likes_per_day,
  drop column if exists minutes_between,
  add column if not exists minutes_per_like numeric not null default 4.5 check (minutes_per_like between 0.5 and 1440),
  add column if not exists likes_per_visit integer not null default 3 check (likes_per_visit between 0 and 50),
  add column if not exists minutes_for_4th integer not null default 45 check (minutes_for_4th > 0),
  add column if not exists minutes_for_5th integer not null default 90 check (minutes_for_5th > 0),
  add column if not exists own_likes_per_day integer not null default 10 check (own_likes_per_day between 0 and 200),
  add column if not exists minutes_per_other_like numeric not null default 3 check (minutes_per_other_like between 0.5 and 1440),
  add column if not exists other_likes_per_day integer not null default 40 check (other_likes_per_day between 0 and 1000),
  add column if not exists first_comment_points integer not null default 1 check (first_comment_points between 0 and 50),
  add column if not exists every_page_points integer not null default 1 check (every_page_points between 0 and 50);
alter table public.buddy_settings alter column per_writer_per_day set default 10, alter column site_per_day set default 2000;
-- Only where nobody has changed them by hand.
update public.buddy_settings set per_writer_per_day = 10 where per_writer_per_day = 3;
update public.buddy_settings set site_per_day = 2000 where site_per_day = 200;

alter table public.buddy_gifts
  add column if not exists comment_id bigint unique references public.post_comments (id) on delete cascade,
  add column if not exists every_page boolean not null default false;
grant select (id, to_user, log_id, post_id, comment_id, every_page, points, created_at) on public.buddy_gifts to authenticated;
drop policy if exists "Members see Dougy's likes and their own surprises" on public.buddy_gifts;
create policy "Members see Dougy's likes and their own surprises" on public.buddy_gifts
  for select to authenticated using (num_nonnulls(log_id, post_id, comment_id) > 0 or to_user = (select auth.uid()));

-- How long someone has been on the site this visit, and when Dougy likes something next. Nobody can read it.
create table if not exists public.buddy_visits (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  seen_at timestamptz not null default now(),
  seconds integer not null default 0,
  likes integer not null default 0,
  next_like_at timestamptz not null,   -- something of their own
  next_other_at timestamptz not null   -- something of someone else's
);
alter table public.buddy_visits enable row level security;
revoke all on public.buddy_visits from anon, authenticated;

-- The same as in supabase-m22-picked-for-you.sql, in case that one hasn't run yet.
create or replace function public.consumption_family(method text)
returns text
language sql immutable set search_path = '' as $$
  select case
    when method in ('bowl', 'pipe', 'roll', 'smoked', 'smoking') then 'smoke'
    when method in ('dab', 'edible', 'vape') then method
  end;
$$;

-- How well a log or post fits a member; 0 means it doesn't. The one place to add more to match on, such as the answers
-- from a new profile setup. How people consume is private: it only ever counts the way Picked for you does, as 3 or
-- more members who consume the same way loving that strain. It never looks at how the writer consumes, it never makes
-- something fit by itself, and nothing on the site says why he liked something.
create or replace function public.buddy_match(member uuid, kind text, item bigint)
returns integer
language sql stable security definer set search_path = '' as $$
  select case when kind = 'log' then (
    with l as (select x.id, x.strain_id from public.strain_logs x where x.id = item),
    fit as (
      select
        -- Terpenes on their Terpene Profile.
        2 * (select count(distinct t.terpene_id) from public.log_tags t join public.profile_picks k
               on k.user_id = member and k.kind = 'terpene' and k.terpene_id = t.terpene_id where t.log_id = item)
        -- Feelings and activities they like.
        + (select count(distinct t.id) from public.log_tags t join public.profile_picks k
             on k.user_id = member and (k.effect_id = t.effect_id or k.activity_id = t.activity_id) where t.log_id = item)
        -- A strain they love, logged or want to try.
        + 2 * (exists (select 1 from l join public.profile_picks k on k.user_id = member and k.strain_id = l.strain_id)
            or exists (select 1 from l join public.try_list y on y.user_id = member and y.strain_id = l.strain_id)
            or exists (select 1 from l join public.strain_logs m on m.user_id = member and m.strain_id = l.strain_id))::integer as n
    )
    select case when n = 0 then 0 else n + (
      select (count(distinct f.user_id) >= 3)::integer
      from l join public.strain_logs f on f.strain_id = l.strain_id and f.hearts >= 4 and f.user_id <> member
      join public.profiles w on w.id = f.user_id and not w.is_demo
      join public.user_preferences fp on fp.user_id = f.user_id
      join public.user_preferences mp on mp.user_id = member
      where exists (select 1 from unnest(fp.consumption_methods) a join unnest(mp.consumption_methods) b
                    on public.consumption_family(a) = public.consumption_family(b))) end
    from fit)
  else (
    select
      -- A topic or sub-topic they follow.
      3 * exists (select 1 from public.topic_follows f where f.user_id = member and f.topic_id = p.topic_id
                    and (f.about = '' or f.about = lower(coalesce(p.about, ''))))::integer
      -- A topic they post in, comment on or give Joint Points in.
      + 2 * (exists (select 1 from public.posts q where q.user_id = member and q.topic_id = p.topic_id)
          or exists (select 1 from public.post_comments c join public.posts q on q.id = c.post_id where c.user_id = member and q.topic_id = p.topic_id)
          or exists (select 1 from public.post_votes v join public.posts q on q.id = v.post_id where v.user_id = member and v.vote = 1 and q.topic_id = p.topic_id))::integer
    from public.posts p where p.id = item)
  end::integer
$$;
revoke execute on function public.buddy_match(uuid, text, bigint) from public, anon, authenticated;

-- The browser calls this every minute or so while the page is open, with the logs and posts on the screen.
-- Returns what Dougy likes now, or nothing. yours: it's something of the caller's own, which may not be on the screen.
create or replace function public.buddy_visit(logs bigint[] default '{}', posts bigint[] default '{}')
returns table (kind text, id bigint, yours boolean)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  s public.buddy_settings;
  v public.buddy_visits;
  day timestamptz := now() - interval '24 hours';
  own_due boolean;
  other_due boolean;
  pick record;
begin
  select * into s from public.buddy_settings;
  if me is null or s.gives_points is not true then return; end if;
  if not exists (select 1 from public.profiles p where p.id = me and not p.is_demo) then return; end if;

  -- Count the time since the last call, up to 3 minutes of it; after half an hour away it's a new visit.
  -- Each wait is somewhere between 0.4 and 1.6 times the usual one, so it never feels like a clock.
  insert into public.buddy_visits as b (user_id, next_like_at, next_other_at)
  values (me, now() + make_interval(secs => s.minutes_per_like * 60 * (0.4 + random() * 1.2)),
              now() + make_interval(secs => s.minutes_per_other_like * 60 * (0.4 + random() * 1.2)))
  on conflict (user_id) do update set
    seconds = case when b.seen_at < now() - interval '30 minutes' then 0
                   else b.seconds + least(180, extract(epoch from now() - b.seen_at))::integer end,
    likes = case when b.seen_at < now() - interval '30 minutes' then 0 else b.likes end,
    next_like_at = case when b.seen_at < now() - interval '30 minutes' then excluded.next_like_at else b.next_like_at end,
    next_other_at = case when b.seen_at < now() - interval '30 minutes' then excluded.next_other_at else b.next_other_at end,
    seen_at = now()
  returning * into v;
  own_due := now() >= v.next_like_at
    and v.likes < s.likes_per_visit + (v.seconds >= s.minutes_for_4th * 60)::integer + (v.seconds >= s.minutes_for_5th * 60)::integer;
  other_due := now() >= v.next_other_at and cardinality(logs) + cardinality(posts) > 0;
  if not (own_due or other_due) then return; end if;

  -- One gift at a time on the whole site, so no limit can be slipped past by asking twice at once.
  perform pg_advisory_xact_lock(hashtextextended('buddy_gifts', 180));
  if (select count(*) from public.buddy_gifts g where g.created_at > day) >= s.site_per_day then return; end if;

  -- Something of their own.
  if own_due and (select count(*) from public.buddy_gifts g where g.to_user = me and g.with_user = me and g.created_at > day
                  and num_nonnulls(g.log_id, g.post_id, g.comment_id) = 1) < s.own_likes_per_day then
    select c.* into pick
    from (
      select 'log' as kind, l.id from public.strain_logs l
      where l.user_id = me and l.created_at > now() - interval '90 days'
        and not exists (select 1 from public.buddy_gifts g where g.log_id = l.id)
      union all
      select 'post', p.id from public.posts p
      where p.user_id = me and p.created_at > now() - interval '90 days' and p.hidden_at is null
        and not exists (select 1 from public.buddy_gifts g where g.post_id = p.id)
      union all
      select 'comment', c.id from public.post_comments c
      where c.user_id = me and c.created_at > now() - interval '90 days' and c.hidden_at is null
        and not exists (select 1 from public.buddy_gifts g where g.comment_id = c.id)
    ) c
    -- What's on the screen first, so they see him do it.
    order by (c.kind = 'log' and c.id = any (logs)) or (c.kind = 'post' and c.id = any (posts)) desc, random()
    limit 1;
    if pick.id is not null then
      insert into public.buddy_gifts (to_user, with_user, log_id, post_id, comment_id)
      values (me, me, case when pick.kind = 'log' then pick.id end, case when pick.kind = 'post' then pick.id end, case when pick.kind = 'comment' then pick.id end);
      update public.buddy_visits b set likes = b.likes + 1,
        next_like_at = now() + make_interval(secs => s.minutes_per_like * 60 * (0.4 + random() * 1.2))
      where b.user_id = me;
      return query select pick.kind, pick.id, true;
      return;
    end if;
  end if;

  -- Something of someone else's that fits them.
  if not other_due or (select count(*) from public.buddy_gifts g where g.with_user = me and g.to_user <> me and g.created_at > day) >= s.other_likes_per_day then
    return;
  end if;
  select c.* into pick
  from (
    select 'log' as kind, l.id, l.user_id from public.strain_logs l
    where l.id = any (logs[1:60]) and l.created_at > now() - interval '90 days'
      and not exists (select 1 from public.buddy_gifts g where g.log_id = l.id)
    union all
    select 'post', p.id, p.user_id from public.posts p
    where p.id = any (posts[1:60]) and p.created_at > now() - interval '90 days' and p.hidden_at is null
      and not exists (select 1 from public.buddy_gifts g where g.post_id = p.id)
      -- Not one they've disliked.
      and not exists (select 1 from public.post_votes d where d.post_id = p.id and d.user_id = me and d.vote = -1)
  ) c
  join public.profiles w on w.id = c.user_id and not w.is_demo
  cross join lateral (select public.buddy_match(me, c.kind, c.id) as fits) m
  where c.user_id <> me and m.fits > 0
    and (select count(*) from public.buddy_gifts g where g.to_user = c.user_id and g.with_user is distinct from c.user_id and g.created_at > day) < s.per_writer_per_day
  -- At random, with better odds for a better fit.
  order by random() * m.fits desc
  limit 1;
  if pick.id is null then return; end if;
  insert into public.buddy_gifts (to_user, with_user, log_id, post_id)
  values (pick.user_id, me, case when pick.kind = 'log' then pick.id end, case when pick.kind = 'post' then pick.id end);
  update public.buddy_visits b set next_other_at = now() + make_interval(secs => s.minutes_per_other_like * 60 * (0.4 + random() * 1.2))
  where b.user_id = me;
  return query select pick.kind, pick.id, false;
end;
$$;
revoke execute on function public.buddy_visit(bigint[], bigint[]) from public, anon, authenticated;
grant execute on function public.buddy_visit(bigint[], bigint[]) to authenticated;

-- The first comment of the day (New York time) gets a point from Dougy. Never stops a comment from posting.
create or replace function public.buddy_first_comment()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  s public.buddy_settings;
  today timestamptz := date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';
begin
  if tg_op = 'UPDATE' then
    -- An admin's comment handed over to a team account.
    delete from public.buddy_gifts where comment_id = new.id;
    return null;
  end if;
  select * into s from public.buddy_settings;
  if s.gives_points is not true or s.first_comment_points = 0
     or exists (select 1 from public.profiles p where p.id = new.user_id and p.is_demo) then return null; end if;
  perform pg_advisory_xact_lock(hashtextextended('buddy_gifts', 180));
  if exists (select 1 from public.buddy_gifts g where g.to_user = new.user_id and g.comment_id is not null and g.created_at >= today)
     or (select count(*) from public.buddy_gifts g where g.created_at > now() - interval '24 hours') >= s.site_per_day then return null; end if;
  insert into public.buddy_gifts (to_user, with_user, comment_id, points) values (new.user_id, new.user_id, new.id, s.first_comment_points);
  return null;
exception when others then
  return null;
end;
$$;
revoke execute on function public.buddy_first_comment() from public, anon, authenticated;
drop trigger if exists buddy_first_comment on public.post_comments;
create trigger buddy_first_comment after insert or update of user_id on public.post_comments
  for each row execute function public.buddy_first_comment();

-- They've looked at every page today: a point, once a day. Returns it, or nothing if they've had today's.
create or replace function public.buddy_every_page()
returns table (id bigint, points integer)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  s public.buddy_settings;
  today timestamptz := date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';
begin
  select * into s from public.buddy_settings;
  if me is null or s.gives_points is not true or s.every_page_points = 0 then return; end if;
  if not exists (select 1 from public.profiles p where p.id = me and not p.is_demo) then return; end if;
  perform pg_advisory_xact_lock(hashtextextended('buddy_gifts', 180));
  if exists (select 1 from public.buddy_gifts g where g.to_user = me and g.every_page and g.created_at >= today)
     or (select count(*) from public.buddy_gifts g where g.created_at > now() - interval '24 hours') >= s.site_per_day then return; end if;
  return query insert into public.buddy_gifts as n (to_user, with_user, every_page, points) values (me, me, true, s.every_page_points)
    returning n.id, n.points;
end;
$$;
revoke execute on function public.buddy_every_page() from public, anon, authenticated;
grant execute on function public.buddy_every_page() to authenticated;

-- Same surprise as before; it only needed to stop counting the two new kinds of gift as surprises.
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
  if exists (select 1 from public.buddy_gifts g where g.to_user = me and num_nonnulls(g.log_id, g.post_id, g.comment_id) = 0 and not g.every_page
             and g.created_at > now() - interval '24 hours')
     or (select count(*) from public.buddy_gifts g where g.created_at > now() - interval '24 hours') >= s.site_per_day then
    return 0;
  end if;
  insert into public.buddy_gifts (to_user, with_user, points) values (me, me, s.surprise_points);
  return s.surprise_points;
end;
$$;
revoke execute on function public.buddy_surprise() from public, anon, authenticated;
grant execute on function public.buddy_surprise() to authenticated;

notify pgrst, 'reload schema';
