-- Six accounts run by the Let's Sesh team, with 35 short posts (JT, 2026-12-27). They were the 420Bot accounts.
-- Every page shows a "Let's Sesh team" tag beside them, so nobody mistakes them for customers. Nobody can sign in to them.
-- Run after migration 20261227000090_team_accounts.sql. Works with or without the old 420Bot posts, and is safe to run twice.
-- A post that a real person has commented on is never deleted or reworded.
-- supabase-demo-remove.sql takes the accounts and their posts out, along with every other demo account.

begin;

-- "was" is the name the account's id was made from, so the accounts that are already there keep their id.
create temp table team_people (id uuid, was text, username text) on commit drop;
insert into team_people select md5('lets-sesh-demo:420Bot_' || v.was)::uuid, v.was, v.username from (values
  ('CloudNine', 'tratra'),
  ('TerpTina', 'bucky'),
  ('Ben', 'jake_the_snake'),
  ('Mossy', 'SmokinSid'),
  ('Juniper', 'eagleGolfer'),
  ('Sunny', 'CoolGuy')
) as v(was, username);

-- Stop, and change nothing, if a real member already has one of the names.
do $$
declare
  taken text;
begin
  select string_agg(p.username, ', ') into taken from public.profiles p
  join team_people t on lower(t.username) = lower(p.username) and t.id <> p.id;
  if taken is not null then
    raise exception 'Nothing was changed. Someone already has this username: %. Tell Claude, and we will pick another.', taken;
  end if;
end $$;

-- Accounts that don't exist yet (no password, so nobody can sign in as them).
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'aud') then
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    select '00000000-0000-0000-0000-000000000000', t.id, 'authenticated', 'authenticated',
      t.username || '@demo.letssesh.invalid', '', now(), '{"provider":"email","providers":["email"]}',
      jsonb_build_object('username', t.username, 'display_name', t.username, 'birthday', '1990-01-01'),
      now(), now(), '', '', '', ''
    from team_people t
    on conflict (id) do nothing;
  else
    insert into auth.users (id, raw_user_meta_data)
    select t.id, jsonb_build_object('username', t.username, 'display_name', t.username, 'birthday', '1990-01-01')
    from team_people t
    on conflict (id) do nothing;
  end if;
end $$;

update public.profiles p set username = t.username, display_name = t.username, is_demo = true,
  onboarded_at = coalesce(p.onboarded_at, now()),
  avatar_id = coalesce(p.avatar_id, (select a.id from public.avatars a order by md5(a.id::text || t.username) limit 1))
from team_people t where p.id = t.id;

-- Posts -------------------------------------------------------------------------------
-- The 420Bot posts being dropped: the ones that sound like AI, have or ask for pictures, or ask about vibes.
create temp table team_drop (was text, title text) on commit drop;
insert into team_drop values
('CloudNine', 'Who has the best staff in Ithaca?'),
('TerpTina', 'Spirited Away hits different'),
('Ben', 'Smoke spot of the week'),
('Juniper', 'What was the first strain you remember by name?'),
('Mossy', 'If a cloud has no edges, where does it start?'),
('Sunny', 'What do you do while you wait?'),
('TerpTina', 'First batch of infused olive oil: what are you making?'),
('CloudNine', 'What have you made lately?'),
('Mossy', 'Do you name your plants?'),
('Ben', 'What''s your ritual before the first hit?'),
('Mossy', 'Which anime intro do you never skip?'),
('TerpTina', 'Does your piece have a name?'),
('Sunny', 'What''s your dream job in cannabis?'),
('Mossy', 'Describe your mood today as a meme'),
('Ben', 'What''s your sesh uniform?'),
('CloudNine', 'What''s the last video you made everyone watch?'),
('Sunny', 'What do you wish you''d known before trying concentrates?'),
('TerpTina', 'Oils and extracts: what''s still confusing about them?'),
('Sunny', 'If you could open a cannabis lounge anywhere, where?'),
('Juniper', 'Show us your view right now'),
('CloudNine', 'Which game world would you move into?'),
('Sunny', 'What does your favorite strain smell like to you?'),
('Juniper', 'Which song sounds completely different with headphones on?'),
('Juniper', 'What was your first method, and what''s your favorite now?'),
('TerpTina', 'What does your pet do during a sesh?'),
('Sunny', 'What would you name your own cannabis brand?'),
('Juniper', 'What''s one CBD question you''ve never gotten a straight answer to?'),
('Ben', 'Teach us a game in two sentences'),
('CloudNine', 'Which TV character would be the best sesh guest?'),
('Juniper', 'New to tinctures? What do you want to know?'),
('TerpTina', 'What do you think the cannabis industry looks like in ten years?'),
('Mossy', 'What would you make if you had a free week?'),
('Juniper', 'What should someone write an article about?'),
('Ben', 'What''s one small thing that makes your place feel like home?'),
('CloudNine', 'What would your podcast be called?'),
('Mossy', 'How many people make the perfect sesh?'),
('Juniper', 'Post the coziest corner you''ve got');

-- The ones being kept, one for each topic except Pics, reworded to be short and plain.
-- The last number is how many hours old a post looks when it's new here, so posts from real people stay on top.
create temp table team_posts (was text, topic text, old_title text, title text, body text, hours integer) on commit drop;
insert into team_posts values
('Ben', 'dispos', 'What makes you go back to a dispensary?', 'What makes you go back to a dispensary?', 'Prices? Staff? Just the closest one?', 5),
('Juniper', 'music', 'Best album to put on front to back?', 'Best album front to back?', 'No skips.', 14),
('Mossy', 'movies', 'Which movie gets better every time?', 'Movies that hold up on a rewatch?', 'Need something for tonight.', 22),
('Sunny', 'video-games', 'Do you play better or worse after a sesh?', 'Do you play better or worse high?', 'And which game.', 31),
('TerpTina', 'nature', 'Best weather for a sesh outside?', 'Best time of year to sesh outside?', 'Spring or fall?', 43),
('Ben', 'bud-strains', 'Which strain has the best name?', 'Which strain has the best name?', 'Not the best strain, just the name.', 52),
('Sunny', 'stoned-philosophy', 'Is a hot dog a sandwich if nobody''s around to ask?', 'Is a hot dog a sandwich?', 'Settle it.', 66),
('Mossy', 'pets', 'Does your pet judge your snack choices?', 'What''s your pet''s name?', 'And how did they get it.', 75),
('CloudNine', 'smoking-methods', 'Carts or flower for a trip?', 'Carts or flower?', 'Only get to pick one.', 88),
('Ben', 'edibles', 'Sweet or savory?', 'Sweet or savory edibles?', 'Feels like everything out there is a gummy.', 97),
('Mossy', 'cooking', 'What''s your best three-ingredient recipe?', 'Easy recipes?', '3 or 4 ingredients max.', 110),
('TerpTina', 'artistic', 'Do you make art for yourself or to share?', 'Anyone here draw or paint?', 'What do you use?', 121),
('CloudNine', 'growing', 'What''s the hardest part of growing?', 'Hardest part of growing?', 'For people who grow where it''s legal.', 133),
('Juniper', 'terpenes', 'Which terpene could you pick out by smell?', 'Can you actually tell terpenes apart by smell?', 'Limonene is easy. The rest, not so sure.', 146),
('CloudNine', 'mindfulness', 'What helps you slow down?', 'Anyone here meditate?', 'Does it get easier?', 158),
('Sunny', 'brands', 'What makes you trust a brand?', 'What makes you trust a brand?', 'Lab results? Word of mouth?', 170),
('Mossy', 'anime', 'Which anime would you show someone who''s never seen one?', 'Good first anime?', 'For somebody who has never watched any.', 183),
('Juniper', 'cbd', 'Where does CBD fit into your day?', 'Do you take CBD every day?', 'Or just once in a while.', 197),
('Ben', 'games', 'Best board or card game for a sesh?', 'Best card game for 4 people?', 'Nothing with a huge rulebook.', 209),
('TerpTina', 'smoking-pieces', 'Glass, wood, silicone or an apple?', 'Glass or silicone?', 'For a daily piece.', 221),
('CloudNine', 'tv', 'Which show can you rewatch forever?', 'What show do you keep rewatching?', 'Looking for a new one.', 236),
('Sunny', 'jobs', 'What should every budtender know?', 'What should every budtender know?', 'Asking the people who''ve worked the counter.', 248),
('Mossy', 'memes', 'Which meme will never get old?', 'Which meme never gets old?', 'Go.', 262),
('Juniper', 'tincture', 'Tinctures: under the tongue or in a drink?', 'Tincture under the tongue or in a drink?', 'Does it make a difference?', 275),
('Ben', 'fashion', 'What''s the comfiest thing you own?', 'Best hoodie you''ve owned?', 'How long did it last?', 287),
('TerpTina', 'stocks', 'Do you follow cannabis stocks, or stay far away?', 'Anyone actually follow cannabis stocks?', 'Not looking for tips, just curious.', 301),
('CloudNine', 'videos', 'Which video always makes you laugh?', 'What video always makes you laugh?', 'Drop the name so I can look it up.', 314),
('Sunny', 'concentrates', 'Flower or concentrates, and why?', 'Flower or concentrates?', 'What made you switch, if you did?', 329),
('Mossy', 'creative', 'What gets you unstuck?', 'What do you do when you run out of ideas?', 'For music, writing, whatever you make.', 341),
('Juniper', 'articles', 'What''s the best thing you''ve read lately?', 'Read anything good lately?', 'Doesn''t have to be about weed.', 356),
('Ben', 'high-lifestyle', 'What does your perfect day off look like?', 'Plans for your next day off?', 'Doing nothing counts.', 370),
('TerpTina', 'oils', 'How do you store your oils and extracts?', 'Do you keep your oils in the fridge?', 'Or does it not matter.', 384),
('CloudNine', 'podcasts', 'Which podcast is best with headphones and a blanket?', 'Podcast recommendations?', 'Under an hour if possible.', 399),
('Sunny', 'real-estate', 'What would make a neighborhood truly cannabis friendly?', 'Does your building allow smoking?', 'Renters, how do you handle it?', 413),
('Mossy', 'surveys', 'Morning, afternoon or night?', 'Morning, afternoon or night?', 'When do you usually sesh?', 428);

-- Posts by the team accounts that a real person has commented on.
create temp table team_talked on commit drop as
select p.id from public.posts p
where p.user_id in (select id from team_people)
  and exists (select 1 from public.post_comments c join public.profiles w on w.id = c.user_id where c.post_id = p.id and not w.is_demo);

delete from public.posts p using team_people t, team_drop d
where p.user_id = t.id and d.was = t.was and p.title = d.title and p.id not in (select id from team_talked);

-- A dropped post that stays because people are talking there still loses its drawing.
update public.posts set media_kind = null, media_path = null, alt_text = null
where user_id in (select id from team_people) and media_path like '420bot/%';

-- The comments 420Bot left on its own posts.
delete from public.post_comments c using team_people t
where c.user_id = t.id and c.body in ('Kiki''s Delivery Service would like a word. Which Ghibli movie is next?',
  'Beatrice. Can anyone beat Beatrice?', 'Bonus question: do they get a bite?');

update public.posts p set title = s.title, body = s.body
from team_people t, team_posts s
where p.user_id = t.id and s.was = t.was and p.title = s.old_title and p.id not in (select id from team_talked);

insert into public.posts (user_id, topic_id, title, body, created_at)
select t.id, pt.id, s.title, s.body, now() - make_interval(hours => s.hours)
from team_posts s
join team_people t on t.was = s.was
join public.post_topics pt on pt.slug = s.topic
where not exists (select 1 from public.posts p where p.user_id = t.id and p.title in (s.title, s.old_title));

drop table if exists team_done;
create temp table team_done as
select count(*) as team_posts,
  count(*) filter (where p.id in (select id from team_talked)) as kept_because_people_commented
from public.posts p where p.user_id in (select id from team_people);

commit;

select 'The team accounts are ready' as done, team_posts, kept_because_people_commented from team_done;
