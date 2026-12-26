-- Posts (JT, 2026-12-26): the 420 Hub "Blog" page, renamed. Every post sits under one topic.
-- "Brands" and "Dispo's" are topics too, and a post there can name the exact brand or shop.
-- Think Reddit, with topics in place of subreddits: people follow topics, and posts can carry a sub-topic.
-- To change topics or sub-topics later, edit post_topics and post_subtopics in the Table Editor.
-- Safe to run more than once.

-- Topics: JT's list, plus Brands and Dispo's. Kept apart from room_topics, so a change here
-- never changes what Sesh Rooms offers.
create table if not exists public.post_topics (
  id smallint generated always as identity primary key,
  slug text not null unique check (slug ~ '^[a-z0-9-]{2,40}$'),
  name text not null unique,
  detail text,                                -- the smaller line under a longer topic
  kind text not null default 'topic' check (kind in ('topic', 'brand', 'dispensary')),
  sort smallint not null default 0
);
alter table public.post_topics enable row level security;
drop policy if exists "Anyone can read post topics" on public.post_topics;
create policy "Anyone can read post topics" on public.post_topics for select using (true);
revoke all on public.post_topics from anon, authenticated;
grant select on public.post_topics to anon, authenticated;

insert into public.post_topics (slug, name, detail, kind, sort) values
  ('brands', 'Brands', 'Cannabis brands & companies', 'brand', 1),
  ('dispos', 'Dispo''s', 'Dispensaries', 'dispensary', 2),
  ('pics', 'Pics', null, 'topic', 10),
  ('creative', 'Creative', null, 'topic', 11),
  ('smoking-pieces', 'Smoking Pieces', 'Bongs, bubblers, bowls & beyond', 'topic', 12),
  ('artistic', 'Artistic', null, 'topic', 13),
  ('videos', 'Videos', null, 'topic', 14),
  ('nature', 'Nature', null, 'topic', 15),
  ('stoned-philosophy', 'Stoned Philosophy', null, 'topic', 16),
  ('surveys', 'Surveys', null, 'topic', 17),
  ('podcasts', 'Podcasts', null, 'topic', 18),
  ('smoking-methods', 'Smoking Methods', 'Vaporizers, joints, chillums, apples etc', 'topic', 19),
  ('bud-strains', 'Bud Strains', null, 'topic', 20),
  ('cbd', 'CBD', null, 'topic', 20),
  ('terpenes', 'Terpenes', null, 'topic', 21),
  ('edibles', 'Edibles', null, 'topic', 22),
  ('tincture', 'Tincture', null, 'topic', 23),
  ('concentrates', 'Concentrates & Distillates', null, 'topic', 24),
  ('oils', 'Oils & Extracts', null, 'topic', 25),
  ('stocks', 'Cannabis Stocks & NFT''s', null, 'topic', 26),
  ('jobs', 'Cannabis Job Openings', null, 'topic', 27),
  ('real-estate', 'Cannabis Real Estate', null, 'topic', 27),
  ('video-games', 'Video Games', null, 'topic', 28),
  ('games', 'Games', null, 'topic', 29),
  ('articles', 'Articles', null, 'topic', 30),
  ('growing', 'Growing', null, 'topic', 31),
  ('memes', 'Memes', null, 'topic', 32),
  ('anime', 'Anime', null, 'topic', 33),
  ('music', 'Music', null, 'topic', 34),
  ('pets', 'Pets', null, 'topic', 35),
  ('cooking', 'Cooking/Baking', null, 'topic', 36),
  ('movies', 'Movies', null, 'topic', 37),
  ('tv', 'TV', null, 'topic', 38),
  ('mindfulness', 'Mindfulness', null, 'topic', 39),
  ('high-lifestyle', 'High LifeStyle', null, 'topic', 40),
  ('fashion', 'Fashion', null, 'topic', 41)
on conflict do nothing;   -- running this file again keeps any changes made in the Table Editor

-- Sub-topics: optional tags inside a topic, from JT's 2021 layout doc and 2023 wireframe (Movies).
-- Brands and Dispo's don't need any here, since the brand or shop a post names works the same way.
create table if not exists public.post_subtopics (
  id integer generated always as identity primary key,
  topic_id smallint not null references public.post_topics (id) on delete cascade,
  name text not null check (char_length(name) between 2 and 80),
  sort smallint not null default 0
);
create unique index if not exists post_subtopics_name_idx on public.post_subtopics (topic_id, lower(name));
alter table public.post_subtopics enable row level security;
drop policy if exists "Anyone can read sub-topics" on public.post_subtopics;
create policy "Anyone can read sub-topics" on public.post_subtopics for select using (true);
revoke all on public.post_subtopics from anon, authenticated;
grant select on public.post_subtopics to anon, authenticated;
insert into public.post_subtopics (topic_id, name, sort)
select t.id, n.name, n.ord
from (values
  ('artistic', array['Drawing', 'Painting', 'Design', 'Sculpting', 'Crafting', 'Pottery', 'Sewing & Knitting', 'Tattoos']),
  ('creative', array['Drawing', 'Painting', 'Dance', 'Sculpting', 'Building', 'Crafting', 'Woodwork', 'Glass Blowing', 'Making Music', 'Making Beats']),
  ('pics', array['Memes', 'Smoke Spots', 'Nature', 'Nice Bud', 'Pieces']),
  ('smoking-pieces', array['Bowls', 'Bongs', 'Bubblers', 'Rigs', 'Unconventional Pieces', 'Chillums', 'Gravity Bongs']),
  ('smoking-methods', array['Vaporizers', 'Joints', 'Blunts']),
  ('bud-strains', array['Indica', 'Sativa', 'Indica Based Hybrid', 'Sativa Based Hybrid', 'Delta8']),
  ('concentrates', array['Concentrates', 'Distillates', 'Shatter', 'Crumble']),
  ('oils', array['Oils', 'Extracts', 'Wax', 'CBD Oil']),
  ('stocks', array['Stocks', 'NFT''s', 'MJ', 'Canopy Growth Corp', 'Aurora Cannabis', 'Tilray Inc']),
  ('video-games', array['League of Legends', 'Rocket League', 'COD', 'Battlefield', 'Madden', 'NBA 2k', 'NHL', 'UFC', 'Ultimate Bass Fishing']),
  ('anime', array['One Piece', 'Naruto', 'DBZ', 'Cowboy Bebop', 'Jojo''s Bizarre Adventure', 'Baki', 'Bleach', 'Avatar The Last Airbender', 'Legend of Korra', 'Studio Ghibli']),
  ('music', array['Rap', 'Hip Hop', 'Rock n'' Roll', 'Vibes', 'EDM', 'Country', 'Alternative', 'Underground', 'Soul', 'Folk']),
  ('cooking', array['Recipes', 'THC-Infusion']),
  ('movies', array['Comedy', 'Horror', 'Drama', 'International', 'A24', 'Romance', 'Studio Ghibli', 'Netflix OG''s', 'Prime Movies']),
  ('mindfulness', array['Meditation', 'Breathwork', 'Yoga', 'Venting is Healthy', 'Problem Solving', 'Advice']),
  ('high-lifestyle', array['Fashion', 'Travel', 'Work', 'Passions', 'Side-Gigs', 'Home Decor', 'Home Remedies', 'Health', 'Fitness', 'Lifting', 'Running', 'Swimming'])
) as x(slug, names)
join public.post_topics t on t.slug = x.slug
cross join lateral unnest(x.names) with ordinality as n(name, ord)
on conflict do nothing;

-- The topics and sub-topics each person follows ("Your Topics" in the wireframe).
-- about is '' for the whole topic, or one sub-topic, brand or shop (in lower case).
create table if not exists public.topic_follows (
  user_id uuid not null references public.profiles (id) on delete cascade,
  topic_id smallint not null references public.post_topics (id) on delete cascade,
  about text not null default '' check (about = lower(about) and char_length(about) <= 80),
  created_at timestamptz not null default now(),
  primary key (user_id, topic_id, about)
);
alter table public.topic_follows enable row level security;
drop policy if exists "Users see the topics they follow" on public.topic_follows;
create policy "Users see the topics they follow" on public.topic_follows for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists "Users follow topics" on public.topic_follows;
create policy "Users follow topics" on public.topic_follows for insert to authenticated with check (user_id = (select auth.uid()));
drop policy if exists "Users unfollow topics" on public.topic_follows;
create policy "Users unfollow topics" on public.topic_follows for delete to authenticated using (user_id = (select auth.uid()));
revoke all on public.topic_follows from anon, authenticated;
grant select, insert, delete on public.topic_follows to authenticated;

-- Posts -----------------------------------------------------------------------------
create table if not exists public.posts (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  topic_id smallint not null references public.post_topics (id),
  about text check (char_length(about) between 2 and 80),        -- the sub-topic, or the brand or dispensary named
  about_place text check (char_length(about_place) <= 80),       -- a dispensary's city and state
  title text not null check (char_length(btrim(title)) between 3 and 100),
  body text check (char_length(body) <= 4000),
  media_kind text check (media_kind in ('photo', 'video')),
  media_path text,
  poster_path text,                                               -- a video's still frame
  alt_text text check (char_length(alt_text) <= 200),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,                                          -- reported by 3 people, waiting for a mod
  cleared_at timestamptz,                                         -- a mod looked and kept it
  check ((media_kind is null) = (media_path is null)),
  check (body is not null or media_path is not null)
);
create index if not exists posts_topic_idx on public.posts (topic_id, created_at desc);
create index if not exists posts_new_idx on public.posts (created_at desc);
create index if not exists posts_about_idx on public.posts (topic_id, lower(about)) where about is not null;
create index if not exists posts_user_idx on public.posts (user_id, created_at desc);

create table if not exists public.post_votes (
  post_id bigint not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  vote smallint not null check (vote in (-1, 1)),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- "Save" in a post's menu: a private list.
create table if not exists public.post_saves (
  user_id uuid not null references public.profiles (id) on delete cascade,
  post_id bigint not null references public.posts (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, post_id)
);

create table if not exists public.post_comments (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  hidden_at timestamptz,
  cleared_at timestamptz
);
create index if not exists post_comments_post_idx on public.post_comments (post_id, created_at);

create table if not exists public.post_reports (
  id bigint generated always as identity primary key,
  post_id bigint not null references public.posts (id) on delete cascade,
  comment_id bigint references public.post_comments (id) on delete cascade,   -- null = the post itself
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reason text not null check (reason in ('violent', 'racist', 'spam', 'illegal_sale', 'jerk', 'other')),
  other_text text check (char_length(other_text) <= 300),
  created_at timestamptz not null default now(),
  handled_at timestamptz
);
create unique index if not exists post_reports_once_idx
  on public.post_reports (post_id, coalesce(comment_id, 0), reporter_id);

-- Everything is read and changed through the functions below, so nothing here is open directly.
alter table public.posts enable row level security;
alter table public.post_votes enable row level security;
alter table public.post_saves enable row level security;
alter table public.post_comments enable row level security;
alter table public.post_reports enable row level security;
revoke all on public.posts, public.post_votes, public.post_saves, public.post_comments, public.post_reports from anon, authenticated;

-- Rules -----------------------------------------------------------------------------
-- Slurs, for sentences rather than names. name_is_blocked glues every word together, which is right
-- for a strain name but trips on ordinary sentences ("let's pick" contains a slur once the gaps go).
-- Here each word is checked on its own, after joining letters that were spaced out on purpose.
create or replace function public.text_has_slur(body text)
returns boolean
language sql stable security definer set search_path = '' as $$
  with plain as (
    select btrim(regexp_replace(translate(lower(coalesce(body, '')), '0134578@$!|', 'oieastbasii'), '[^a-z]+', ' ', 'g')) as words
  ),
  joined as (select words, regexp_replace(words, '(?<=\m[a-z]) (?=[a-z]\M)', '', 'g') as spelled from plain),
  tokens as (select unnest(string_to_array(words, ' ') || string_to_array(spelled, ' ')) as w from joined)
  select exists (
    select 1 from public.blocked_words b join tokens t
      on t.w = b.word or (char_length(b.word) >= 5 and position(b.word in t.w) > 0)
  ) or exists (
    -- Long multi-word phrases, like the ones written as one word on the list.
    select 1 from public.blocked_words b, plain
    where char_length(b.word) >= 9 and position(b.word in replace(plain.words, ' ', '')) > 0
  );
$$;
revoke execute on function public.text_has_slur(text) from public, anon, authenticated;

-- Selling is blocked too, but unlike Sesh Rooms, prices and stock tickers are fine here:
-- people talk about what a dispensary charges, and there's a stocks topic.
create or replace function public.post_text_problem(body text)
returns text
language sql stable security definer set search_path = '' as $$
  select case
    when public.text_has_slur(body) then 'That has words that aren''t allowed on Let''s Sesh.'
    when coalesce(body, '') ~* (
      '(\mvenmo|\mcash ?app\M|\mzelle|\mpaypal'
      || '|\mmy plug\M|\mthe plug\M|\mhmu\M|\mhit me up|\mdm (me )?(for|to)\M|\mtext me\M|\mtelegram|\mwickr|\msignal me\M|\msnap me\M'
      || '|\mi(''m| am)? sell(ing)?\M|\mselling (my|some|an?|these|zips|ounces|pounds|carts|edibles|weed|bud|flower)\M|\mwe (ship|deliver)\M'
      || '|\m(zips|qps|elbows|lbs|pounds) (for|of)\M)'
    ) then 'Buying and selling isn''t allowed on Let''s Sesh (no payment apps, "plugs" or deals).'
  end;
$$;
revoke execute on function public.post_text_problem(text) from public, anon;
grant execute on function public.post_text_problem(text) to authenticated;

-- People restricted after repeat Sesh Room bans can't interact with posts either (JT's ban message).
create or replace function public.require_poster()
returns uuid
language plpgsql stable security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not exists (select 1 from public.profiles p where p.id = me) then
    raise exception 'Please sign in first.';
  end if;
  if exists (select 1 from public.room_lockouts l
             where l.user_id = me and l.kind = 'restricted' and l.lifted_at is null and l.starts_at <= now()
               and (l.ends_at is null or l.ends_at > now())) then
    raise exception 'Your account can''t interact with posts right now. You can send us a message from Contact Us.';
  end if;
  return me;
end;
$$;
revoke execute on function public.require_poster() from public, anon, authenticated;

-- Writing ---------------------------------------------------------------------------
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
  clean_title text := btrim(coalesce(post_title, ''));
  clean_body text := nullif(btrim(coalesce(post_body, '')), '');
  clean_about text := nullif(regexp_replace(btrim(coalesce(about_name, '')), '\s+', ' ', 'g'), '');
  own_file text := '^' || me::text || '/[A-Za-z0-9-]+\.(jpg|mp4|webm|mov)$';
begin
  select * into t from public.post_topics where id = topic;
  if not found then raise exception 'Pick a topic for your post.'; end if;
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

-- 1 = like, -1 = dislike, 0 = take it back.
create or replace function public.vote_post(post bigint, my_vote smallint)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_poster();
begin
  if my_vote not in (-1, 0, 1) then raise exception 'Unknown vote'; end if;
  if not exists (select 1 from public.posts p where p.id = post and p.hidden_at is null and p.user_id <> me) then
    raise exception 'You can''t like or dislike this post.';
  end if;
  if my_vote = 0 then
    delete from public.post_votes v where v.post_id = post and v.user_id = me;
  else
    insert into public.post_votes (post_id, user_id, vote) values (post, me, my_vote)
    on conflict (post_id, user_id) do update set vote = excluded.vote;
  end if;
end;
$$;
revoke execute on function public.vote_post(bigint, smallint) from public, anon;
grant execute on function public.vote_post(bigint, smallint) to authenticated;

create or replace function public.save_post(post bigint, keep boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'Please sign in first.'; end if;
  if keep then
    insert into public.post_saves (user_id, post_id) values (auth.uid(), post) on conflict do nothing;
  else
    delete from public.post_saves x where x.user_id = auth.uid() and x.post_id = post;
  end if;
end;
$$;
revoke execute on function public.save_post(bigint, boolean) from public, anon;
grant execute on function public.save_post(bigint, boolean) to authenticated;

create or replace function public.add_post_comment(post bigint, comment text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_poster();
  clean text := btrim(coalesce(comment, ''));
  problem text;
  new_id bigint;
begin
  if not exists (select 1 from public.posts p where p.id = post and p.hidden_at is null) then
    raise exception 'This post isn''t available anymore.';
  end if;
  if char_length(clean) not between 1 and 1000 then raise exception 'Comments are 1 to 1,000 letters.'; end if;
  problem := public.post_text_problem(clean);
  if problem is not null then raise exception '%', problem; end if;
  if (select count(*) from public.post_comments where user_id = me and created_at > now() - interval '10 minutes') >= 20 then
    raise exception 'That''s a lot of comments. Take a breather and try again in a few minutes.';
  end if;
  insert into public.post_comments (post_id, user_id, body) values (post, me, clean) returning id into new_id;
  return new_id;
end;
$$;
revoke execute on function public.add_post_comment(bigint, text) from public, anon;
grant execute on function public.add_post_comment(bigint, text) to authenticated;

-- Delete your own post (staff: anyone's). Returns its files so the app can remove them too.
create or replace function public.delete_post(post bigint)
returns text[]
language plpgsql security definer set search_path = '' as $$
declare
  files text[];
begin
  delete from public.posts p
  where p.id = post and (p.user_id = auth.uid() or public.is_staff())
  returning array_remove(array[p.media_path, p.poster_path], null) into files;
  if not found then raise exception 'You can''t delete this post.'; end if;
  return files;
end;
$$;
revoke execute on function public.delete_post(bigint) from public, anon;
grant execute on function public.delete_post(bigint) to authenticated;

-- The person who wrote it or staff.
create or replace function public.delete_post_comment(comment_id bigint)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.post_comments c
  where c.id = delete_post_comment.comment_id and (c.user_id = auth.uid() or public.is_staff());
  if not found then raise exception 'You can''t delete this comment.'; end if;
end;
$$;
revoke execute on function public.delete_post_comment(bigint) from public, anon;
grant execute on function public.delete_post_comment(bigint) to authenticated;

-- Report a post or one comment. Three different people reporting it hides it until a mod looks.
create or replace function public.report_post(post bigint, why text, on_comment bigint default null, other text default null)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := public.require_poster();
  n integer;
begin
  if why not in ('violent', 'racist', 'spam', 'illegal_sale', 'jerk', 'other') then raise exception 'Pick a reason.'; end if;
  if not exists (select 1 from public.posts p where p.id = post)
     or (on_comment is not null and not exists (select 1 from public.post_comments c where c.id = on_comment and c.post_id = post)) then
    raise exception 'This isn''t available anymore.';
  end if;
  insert into public.post_reports (post_id, comment_id, reporter_id, reason, other_text)
  values (post, on_comment, me, why, case when why = 'other' then nullif(btrim(left(coalesce(other, ''), 300)), '') end)
  on conflict do nothing;
  select count(*) into n from public.post_reports r
    where r.post_id = post and r.comment_id is not distinct from on_comment and r.handled_at is null;
  if n >= 3 then
    if on_comment is null then
      update public.posts set hidden_at = now() where id = post and hidden_at is null and cleared_at is null;
    else
      update public.post_comments set hidden_at = now() where id = on_comment and hidden_at is null and cleared_at is null;
    end if;
  end if;
end;
$$;
revoke execute on function public.report_post(bigint, text, bigint, text) from public, anon;
grant execute on function public.report_post(bigint, text, bigint, text) to authenticated;

-- Reading ---------------------------------------------------------------------------
-- Visitors can browse, like the Feed. show: 'all', 'mine' (topics I follow) or 'saved'.
create or replace function public.posts_page(
  topic_slug text default null, about_name text default null, sort_by text default 'new',
  only_post bigint default null, show text default 'all', search text default null, page_offset integer default 0, page_size integer default 18
) returns table (
  id bigint, title text, body text, topic text, topic_slug_out text, about text, about_place text,
  media_kind text, media_path text, poster_path text, alt_text text, created_at timestamptz,
  username text, avatar_path text, likes integer, dislikes integer, comments integer, my_vote smallint, mine boolean, saved boolean, hidden boolean
)
language sql stable security definer set search_path = '' as $$
  with cards as (
    select p.*, t.name as topic_name, t.slug,
      (select count(*)::integer from public.post_votes v where v.post_id = p.id and v.vote = 1) as up,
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
    exists (select 1 from public.post_saves x where x.post_id = c.id and x.user_id = auth.uid()), c.hidden_at is not null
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

create or replace function public.post_comment_list(post bigint)
returns table (id bigint, body text, created_at timestamptz, username text, avatar_path text, mine boolean)
language sql stable security definer set search_path = '' as $$
  select c.id, c.body, c.created_at, p.username, a.image_path, c.user_id is not distinct from auth.uid()
  from public.post_comments c
  join public.posts x on x.id = c.post_id
  join public.profiles p on p.id = c.user_id
  left join public.avatars a on a.id = p.avatar_id
  where c.post_id = post and c.hidden_at is null
    and (x.hidden_at is null or x.user_id = auth.uid() or public.is_staff())
  order by c.created_at, c.id
  limit 500;
$$;
revoke execute on function public.post_comment_list(bigint) from public;
grant execute on function public.post_comment_list(bigint) to anon, authenticated;

-- The topics bar: every topic with how many posts it has.
create or replace function public.post_topic_list()
returns table (id smallint, slug text, name text, detail text, kind text, posts integer, following text[], subtopics text[])
language sql stable security definer set search_path = '' as $$
  select t.id, t.slug, t.name, t.detail, t.kind,
    (select count(*)::integer from public.posts p where p.topic_id = t.id and p.hidden_at is null),
    array(select f.about from public.topic_follows f where f.topic_id = t.id and f.user_id = auth.uid() order by f.about),
    array(select s.name from public.post_subtopics s where s.topic_id = t.id order by s.sort, s.name)
  from public.post_topics t order by t.sort, t.name;
$$;
revoke execute on function public.post_topic_list() from public;
grant execute on function public.post_topic_list() to anon, authenticated;

-- Inside a topic: the sub-topics, brands or shops people have posted about, busiest first.
create or replace function public.post_abouts(topic_slug text)
returns table (name text, posts integer)
language sql stable security definer set search_path = '' as $$
  select min(p.about), count(*)::integer
  from public.posts p join public.post_topics t on t.id = p.topic_id
  where t.slug = topic_slug and p.about is not null and p.hidden_at is null
  group by lower(p.about) order by count(*) desc, min(p.about) limit 40;
$$;
revoke execute on function public.post_abouts(text) from public;
grant execute on function public.post_abouts(text) to anon, authenticated;

-- For admins and moderators: what's been reported and not looked at yet.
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
  where r.handled_at is null and public.is_staff()
  group by r.post_id, r.comment_id, p.title, p.body, c.body, pr.username, p.hidden_at, c.hidden_at
  order by count(*) desc, min(r.created_at);
$$;
revoke execute on function public.reported_posts() from public, anon;
grant execute on function public.reported_posts() to authenticated;

-- Staff looked and it's fine: show it again, and later reports won't hide it on their own.
create or replace function public.keep_reported(post bigint, on_comment bigint default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_staff() then raise exception 'Only the Let''s Sesh team can do that.'; end if;
  if on_comment is null then
    update public.posts set hidden_at = null, cleared_at = now() where id = post;
  else
    update public.post_comments set hidden_at = null, cleared_at = now() where id = on_comment and post_id = post;
  end if;
  update public.post_reports set handled_at = now()
    where post_id = post and comment_id is not distinct from on_comment and handled_at is null;
end;
$$;
revoke execute on function public.keep_reported(bigint, bigint) from public, anon;
grant execute on function public.keep_reported(bigint, bigint) to authenticated;

-- Photos and videos. Anyone can view them (visitors browse Posts); people upload only into their own folder.
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('post-media', 'post-media', true, 52428800, array['image/jpeg', 'video/mp4', 'video/webm', 'video/quicktime'])
    on conflict (id) do nothing;

    execute $p$drop policy if exists "Upload your own post media" on storage.objects$p$;
    execute $p$create policy "Upload your own post media" on storage.objects for insert to authenticated
      with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text)$p$;
    execute $p$drop policy if exists "See your own post media files" on storage.objects$p$;
    execute $p$create policy "See your own post media files" on storage.objects for select to authenticated
      using (bucket_id = 'post-media' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_staff()))$p$;
    execute $p$drop policy if exists "Delete your own post media" on storage.objects$p$;
    execute $p$create policy "Delete your own post media" on storage.objects for delete to authenticated
      using (bucket_id = 'post-media' and ((storage.foldername(name))[1] = (select auth.uid())::text or public.is_staff()))$p$;
  end if;
end $$;

-- Tell the API about the new functions right away.
notify pgrst, 'reload schema';
