-- "In my jar" and the question of the day (JT, 2027-01-02): a reason to come back every day while someone is on the
-- same strain for weeks.
-- 1. A strain goes in the jar once. Each day they say how it's treating them, or that they're not having any.
-- 2. The first check-in of the day earns 1 Joint Point, whichever answer it is. Nothing is earned for consuming more or for
--    finishing a jar, and there is no streak to lose.
-- 3. One question a day, posted on Posts by a Let's Sesh team account, so answers are ordinary comments: the same word
--    checks, reports and Joint Points.
-- Run after supabase-m24-dougy-likes-more.sql, and run it again after re-running that one. Safe to run twice.

-- ---------------------------------------------------------------------------
-- 1. Jars and check-ins (private: only their owner can see them)
-- ---------------------------------------------------------------------------
create table if not exists public.jars (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  strain_id bigint not null references public.strains (id) on delete cascade,
  log_id bigint references public.strain_logs (id) on delete cascade,   -- the journal entry it came from
  opened_at timestamptz not null default now(),
  closed_at timestamptz,
  again text check (again in ('yes', 'maybe', 'no'))                    -- "Would you get it again?"
);
create unique index if not exists jars_one_open_idx on public.jars (user_id, strain_id) where closed_at is null;
create index if not exists jars_user_idx on public.jars (user_id, opened_at desc);
create index if not exists jars_log_idx on public.jars (log_id);

create table if not exists public.jar_check_ins (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  jar_id bigint references public.jars (id) on delete cascade,          -- null = not having any that day
  day date not null,                                                    -- the day and hour where they are
  hour smallint not null check (hour between 0 and 23),
  effect_ids smallint[] not null default '{}',
  created_at timestamptz not null default now()
);
create unique index if not exists jar_check_ins_day_idx on public.jar_check_ins (jar_id, day) where jar_id is not null;
create unique index if not exists jar_check_ins_off_idx on public.jar_check_ins (user_id, day) where jar_id is null;
create index if not exists jar_check_ins_user_idx on public.jar_check_ins (user_id, day desc);

-- One row per day somebody checked in: that's the Joint Point. Kept apart, so deleting a jar doesn't take points back.
create table if not exists public.daily_check_ins (
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  primary key (user_id, day)
);

alter table public.jars enable row level security;
alter table public.jar_check_ins enable row level security;
alter table public.daily_check_ins enable row level security;
drop policy if exists "Users see their own jars" on public.jars;
create policy "Users see their own jars" on public.jars for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users see their own jar check-ins" on public.jar_check_ins;
create policy "Users see their own jar check-ins" on public.jar_check_ins for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.jars, public.jar_check_ins, public.daily_check_ins from anon, authenticated;
grant select on public.jars, public.jar_check_ins to authenticated;

-- Puts the strain of one of their entries in the jar. The same strain twice is the same jar.
create or replace function public.open_jar(log bigint)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  entry public.strain_logs;
  found_id bigint;
begin
  select * into entry from public.strain_logs l where l.id = log and l.user_id = auth.uid();
  if entry.id is null then raise exception 'Entry not found'; end if;
  insert into public.jars (user_id, strain_id, log_id) values (entry.user_id, entry.strain_id, entry.id)
  on conflict (user_id, strain_id) where closed_at is null do nothing
  returning id into found_id;
  if found_id is null then
    select j.id into found_id from public.jars j where j.user_id = entry.user_id and j.strain_id = entry.strain_id and j.closed_at is null;
  end if;
  return found_id;
end $$;

-- Smoked and Smoking put the strain in the jar by themselves. (An edible doesn't come in one.)
create or replace function public.jar_from_quick_log() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.jars (user_id, strain_id, log_id)
  select l.user_id, l.strain_id, l.id from public.strain_logs l where l.id = new.log_id
  on conflict (user_id, strain_id) where closed_at is null do nothing;
  return new;
end $$;
drop trigger if exists jar_from_quick_log on public.check_ins;
create trigger jar_from_quick_log after insert on public.check_ins
  for each row when (new.method in ('smoked', 'smoking')) execute function public.jar_from_quick_log();

-- Today's check-in. jar = null means "not having any today". A second answer the same day replaces the first.
create or replace function public.jar_check_in(jar bigint, on_day date, at_hour integer, feelings integer[] default '{}')
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  picked smallint[];
begin
  if me is null then raise exception 'Please sign in first.'; end if;
  -- Their own calendar day, which is never more than a day away from UTC's.
  if on_day is null or abs(on_day - (now() at time zone 'utc')::date) > 1 then raise exception 'Check the date on your device.'; end if;
  if at_hour is null or at_hour not between 0 and 23 then raise exception 'Check the time on your device.'; end if;
  if cardinality(coalesce(feelings, '{}')) > 10 then raise exception 'Pick up to 10 feelings.'; end if;
  select coalesce(array_agg(e.id::smallint order by e.id), '{}') into picked from public.effects e where e.id = any (coalesce(feelings, '{}'));
  if jar is null then
    insert into public.jar_check_ins (user_id, day, hour, effect_ids) values (me, on_day, at_hour, picked)
    on conflict (user_id, day) where jar_id is null do update set effect_ids = excluded.effect_ids;
  else
    if not exists (select 1 from public.jars j where j.id = jar and j.user_id = me and j.closed_at is null) then
      raise exception 'That jar isn''t open anymore.';
    end if;
    if cardinality(picked) = 0 then raise exception 'Pick at least one feeling.'; end if;
    insert into public.jar_check_ins (user_id, jar_id, day, hour, effect_ids) values (me, jar, on_day, at_hour, picked)
    on conflict (jar_id, day) where jar_id is not null do update set effect_ids = excluded.effect_ids;
    -- Having some after all.
    delete from public.jar_check_ins c where c.user_id = me and c.jar_id is null and c.day = on_day;
  end if;
  insert into public.daily_check_ins (user_id, day) values (me, on_day) on conflict do nothing;
end $$;

-- "This jar's empty", and putting it back.
create or replace function public.close_jar(jar bigint, empty boolean default true)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.jars j set closed_at = case when empty then coalesce(j.closed_at, now()) end where j.id = jar and j.user_id = auth.uid();
  if not found then raise exception 'Jar not found'; end if;
exception when unique_violation then
  raise exception 'You already have a newer jar of this strain open.';
end $$;

create or replace function public.rate_jar(jar bigint, answer text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if answer is not null and answer not in ('yes', 'maybe', 'no') then raise exception 'Pick yes, maybe or no.'; end if;
  update public.jars j set again = answer where j.id = jar and j.user_id = auth.uid();
  if not found then raise exception 'Jar not found'; end if;
end $$;

-- "How it treats other members": what people put on their journal entries, never what they say in their private jars.
-- Only for strains that 3 or more other members logged feelings for.
create or replace function public.jar_others(strain_ids bigint[])
returns table (strain_id bigint, members integer, feelings jsonb)
language sql stable security definer set search_path = '' as $$
  with felt as (
    select distinct l.strain_id, l.user_id, t.effect_id
    from public.strain_logs l
    join public.log_tags t on t.log_id = l.id and t.kind = 'effect'
    join public.profiles p on p.id = l.user_id and not p.is_demo
    where l.strain_id = any (strain_ids[1:20]) and l.user_id <> auth.uid()
  ),
  enough as (select f.strain_id, count(distinct f.user_id)::integer as members from felt f group by f.strain_id having count(distinct f.user_id) >= 3),
  counted as (
    select f.strain_id, e.name, count(*)::integer as n,
      row_number() over (partition by f.strain_id order by count(*) desc, e.name) as place
    from felt f join public.effects e on e.id = f.effect_id group by f.strain_id, e.name
  )
  select e.strain_id, e.members,
    (select jsonb_agg(jsonb_build_object('name', c.name, 'count', c.n) order by c.place) from counted c where c.strain_id = e.strain_id and c.place <= 3)
  from enough e;
$$;

-- ---------------------------------------------------------------------------
-- 2. Joint Points: same as before (the one place that counts earned points), plus 1 for each day checked in.
-- ---------------------------------------------------------------------------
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
    + (select count(*) from public.daily_check_ins d where d.user_id = profile_id)
  )::integer;
$$;

-- ---------------------------------------------------------------------------
-- 3. The question of the day. Add, change or remove questions in the Table Editor.
-- ---------------------------------------------------------------------------
create table if not exists public.daily_questions (
  id integer generated always as identity primary key,
  topic text not null references public.post_topics (slug) on update cascade on delete cascade,
  question text not null unique check (char_length(btrim(question)) between 3 and 100),
  asked_on date,                                                        -- the last day it was asked (New York time)
  post_id bigint references public.posts (id) on delete set null
);
create index if not exists daily_questions_asked_idx on public.daily_questions (asked_on);
alter table public.daily_questions enable row level security;
revoke all on public.daily_questions from anon, authenticated;

-- Only the first time, so questions removed later stay removed.
insert into public.daily_questions (topic, question)
select v.topic, v.question from (values
  ('movies', 'What''s the best movie for a lazy weekend?'),
  ('cooking', 'What snack do you make better than anyone else?'),
  ('music', 'What song instantly puts you in a better mood?'),
  ('high-lifestyle', 'What''s one small thing that made you smile this week?'),
  ('tv', 'What show could you rewatch forever?'),
  ('nature', 'Where''s your favorite place to sit outside and do nothing?'),
  ('stoned-philosophy', 'If you could ask the universe one question, what would it be?'),
  ('pets', 'What''s the funniest thing your pet does?'),
  ('terpenes', 'Which smell takes you right back to being a kid?'),
  ('games', 'What board game brings out your competitive side?'),
  ('mindfulness', 'How do you slow down after a long day?'),
  ('music', 'What album do you play front to back, no skips?'),
  ('cooking', 'What''s the best thing to put on toast?'),
  ('creative', 'What would you make if you had a whole free day?'),
  ('movies', 'Which movie makes you laugh every single time?'),
  ('bud-strains', 'What''s the best strain name you''ve ever heard?'),
  ('high-lifestyle', 'Morning person or night owl, and why?'),
  ('video-games', 'What game did you lose the most hours to?'),
  ('anime', 'Which anime should everyone start with?'),
  ('stoned-philosophy', 'What''s a belief you''ve completely changed your mind about?'),
  ('nature', 'Beach, mountains, forest or city?'),
  ('tv', 'Which cartoon raised you?'),
  ('cooking', 'Sweet or salty? Pick a side and defend it.'),
  ('fashion', 'What''s the comfiest thing you own?'),
  ('music', 'What was your first concert?'),
  ('mindfulness', 'What''s a little habit that makes your days better?'),
  ('terpenes', 'Citrus, pine, flowers or spice: which smell is yours?'),
  ('movies', 'Which movie has the best soundtrack?'),
  ('games', 'What''s your go-to card game?'),
  ('high-lifestyle', 'What''s your perfect Sunday, start to finish?'),
  ('stoned-philosophy', 'Is a hot dog a sandwich?'),
  ('pets', 'If your pet could talk, what would they say first?'),
  ('artistic', 'What''s the last piece of art that stopped you in your tracks?'),
  ('cooking', 'What''s the best pizza topping nobody talks about?'),
  ('nature', 'What''s the best sky you''ve ever seen?'),
  ('tv', 'Which fictional family would you want to live with?'),
  ('music', 'What song do you know every word to?'),
  ('creative', 'What hobby have you always wanted to try?'),
  ('video-games', 'Which video game world would you move to?'),
  ('mindfulness', 'What are you grateful for today?'),
  ('movies', 'Which movie ending got you the most?'),
  ('high-lifestyle', 'What''s the best piece of advice you''ve ever been given?'),
  ('podcasts', 'Which podcast episode do you tell everyone about?'),
  ('stoned-philosophy', 'What would aliens find weirdest about us?'),
  ('cooking', 'What''s your favorite thing to cook for other people?'),
  ('bud-strains', 'You discovered a new strain. What do you name it?'),
  ('nature', 'What''s your favorite season, and what makes it the best?'),
  ('fashion', 'What trend should come back right now?'),
  ('games', 'What game did you make up as a kid?'),
  ('music', 'Which artist do you wish more people knew about?'),
  ('tv', 'What show ended way too soon?'),
  ('anime', 'Which character would make the best roommate?'),
  ('high-lifestyle', 'What''s something you''re looking forward to?'),
  ('mindfulness', 'What sound relaxes you the most?'),
  ('movies', 'What movie have you somehow never seen?'),
  ('cooking', 'What''s your favorite drink that isn''t water?'),
  ('stoned-philosophy', 'Would you rather see the past or the future?'),
  ('pets', 'What animal would you be for a day?'),
  ('creative', 'What''s something you made that you''re proud of?'),
  ('high-lifestyle', 'What''s the best trip you''ve ever taken?')
) as v(topic, question)
where not exists (select 1 from public.daily_questions);

-- Today's question with its newest answers. The first member of the day to ask for it gets it posted; the one asked
-- longest ago (or never) is next. Nothing comes back while there's no team account to post it, or after staff remove it.
create or replace function public.today_question()
returns table (post_id bigint, question text, answers integer, answered boolean, latest jsonb)
language plpgsql security definer set search_path = '' as $$
declare
  today date := (now() at time zone 'America/New_York')::date;
  q public.daily_questions;
  team uuid;
begin
  if auth.uid() is null then return; end if;
  select * into q from public.daily_questions d where d.asked_on = today;
  if q.id is null then
    perform pg_advisory_xact_lock(hashtextextended('daily_question', 0));
    select * into q from public.daily_questions d where d.asked_on = today;
  end if;
  if q.id is null then
    select p.id into team from public.profiles p
    where p.is_demo and p.username in ('tratra', 'bucky', 'jake_the_snake', 'SmokinSid', 'eagleGolfer', 'CoolGuy')
    order by p.username = 'tratra' desc, p.username limit 1;
    select * into q from public.daily_questions d order by d.asked_on nulls first, d.id limit 1;
    if team is null or q.id is null then return; end if;
    insert into public.posts (user_id, topic_id, title, body)
    select team, t.id, q.question, 'Today''s question! Tell us in the comments.' from public.post_topics t where t.slug = q.topic
    returning id into q.post_id;
    update public.daily_questions d set asked_on = today, post_id = q.post_id where d.id = q.id;
  end if;
  return query
  select p.id, p.title,
    (select count(*)::integer from public.post_comments c where c.post_id = p.id and c.hidden_at is null),
    exists (select 1 from public.post_comments c where c.post_id = p.id and c.user_id = auth.uid()),
    coalesce((select jsonb_agg(to_jsonb(n) order by n.id desc) from (
      select c.id, c.body, m.username, a.image_path as avatar_path
      from public.post_comments c join public.profiles m on m.id = c.user_id left join public.avatars a on a.id = m.avatar_id
      where c.post_id = p.id and c.hidden_at is null order by c.id desc limit 3) n), '[]'::jsonb)
  from public.posts p where p.id = q.post_id and p.hidden_at is null;
end $$;

-- Supabase gives new functions to everyone by default, so each one is closed first, then opened to members.
revoke execute on function public.points_earned(uuid), public.jar_from_quick_log(), public.open_jar(bigint), public.jar_check_in(bigint, date, integer, integer[]),
  public.close_jar(bigint, boolean), public.rate_jar(bigint, text), public.jar_others(bigint[]), public.today_question()
  from public, anon, authenticated;
grant execute on function public.open_jar(bigint), public.jar_check_in(bigint, date, integer, integer[]),
  public.close_jar(bigint, boolean), public.rate_jar(bigint, text), public.jar_others(bigint[]), public.today_question()
  to authenticated;

notify pgrst, 'reload schema';
