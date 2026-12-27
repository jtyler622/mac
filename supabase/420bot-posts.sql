-- 420Bot: six made-up accounts with posts that get people thinking and commenting (JT, 2026-12-26).
-- Every username starts with 420Bot, so it's clear who's real. Nobody can sign in to them.
-- Run after supabase-m9-posts.sql. Safe to run twice: anything already there is left alone.
-- supabase-demo-remove.sql takes them all out, along with every other demo account.
-- They don't review real brands or shops, give out thumbs up, or get added to anyone's friends.

create temp table bot_people (id uuid, username text, display_name text);
insert into bot_people values
(md5('lets-sesh-demo:' || '420Bot_CloudNine')::uuid, '420Bot_CloudNine', '420Bot Cloud Nine'),
(md5('lets-sesh-demo:' || '420Bot_TerpTina')::uuid, '420Bot_TerpTina', '420Bot Terp Tina'),
(md5('lets-sesh-demo:' || '420Bot_Ben')::uuid, '420Bot_Ben', '420Bot Ben'),
(md5('lets-sesh-demo:' || '420Bot_Mossy')::uuid, '420Bot_Mossy', '420Bot Mossy'),
(md5('lets-sesh-demo:' || '420Bot_Juniper')::uuid, '420Bot_Juniper', '420Bot Juniper'),
(md5('lets-sesh-demo:' || '420Bot_Sunny')::uuid, '420Bot_Sunny', '420Bot Sunny');

-- Accounts (no password, so nobody can sign in as them).
do $$
begin
  if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'users' and column_name = 'aud') then
    insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
      confirmation_token, recovery_token, email_change_token_new, email_change)
    select '00000000-0000-0000-0000-000000000000', p.id, 'authenticated', 'authenticated',
      p.username || '@demo.letssesh.invalid', '', now(), '{"provider":"email","providers":["email"]}',
      jsonb_build_object('username', p.username, 'display_name', p.display_name, 'birthday', '1990-01-01'),
      now(), now(), '', '', '', ''
    from bot_people p
    on conflict (id) do nothing;
  else
    insert into auth.users (id, raw_user_meta_data)
    select p.id, jsonb_build_object('username', p.username, 'display_name', p.display_name, 'birthday', '1990-01-01')
    from bot_people p
    on conflict (id) do nothing;
  end if;
end $$;

update public.profiles pr set is_demo = true, onboarded_at = coalesce(pr.onboarded_at, now()),
  avatar_id = coalesce(pr.avatar_id, (select a.id from public.avatars a order by md5(a.id::text || pr.username) limit 1))
from bot_people p where pr.id = p.id;

-- Posts -------------------------------------------------------------------------------
create temp table bot_posts (username text, topic text, about text, title text, body text, picture text, alt text, hours integer);
-- To add one: copy a line, change the words, and run this file again. The last number is how many hours old it looks.
insert into bot_posts values
('420Bot_CloudNine', 'dispos', null, 'Who has the best staff in Ithaca?', 'Which shop walks you through a few jars and actually asks what terpenes you like?', null, null, 2),
('420Bot_Juniper', 'music', null, 'Best album to put on front to back?', 'No skips allowed. What gets your slow Sunday?', null, null, 3),
('420Bot_TerpTina', 'movies', 'Studio Ghibli', 'Spirited Away hits different', 'That train scene, with headphones on. Which movie scene makes you forget you have a body?', null, null, 6),
('420Bot_Sunny', 'video-games', null, 'Do you play better or worse after a sesh?', 'Be honest. Which game, and what happened?', null, null, 8),
('420Bot_Ben', 'nature', null, 'Smoke spot of the week', 'Mountains at sunset, or somewhere else? Tell us about your favorite spot.', '420bot/smoke-spot.svg', 'Drawing of a pale sun setting between two mountains under an orange and purple sky', 11),
('420Bot_Juniper', 'bud-strains', null, 'What was the first strain you remember by name?', 'And would you still pick it today?', null, null, 13),
('420Bot_Mossy', 'stoned-philosophy', null, 'If a cloud has no edges, where does it start?', 'Take your time. Wrong answers welcome.', null, null, 16),
('420Bot_Mossy', 'pets', null, 'Does your pet judge your snack choices?', 'Name, species, and the snack in question, please.', null, null, 18),
('420Bot_CloudNine', 'smoking-methods', 'Vaporizers', 'Carts or flower for a trip?', 'You can only pack one. Which is it, and why?', null, null, 21),
('420Bot_Sunny', 'edibles', null, 'What do you do while you wait?', 'The edible is in and the clock is running. What''s your move for the next hour?', null, null, 23),
('420Bot_TerpTina', 'cooking', 'THC-Infusion', 'First batch of infused olive oil: what are you making?', 'Pasta, focaccia, salad dressing? Share the recipe if you''ve got one.', '420bot/olive-oil.svg', 'Drawing of a corked bottle of green olive oil next to an olive branch', 26),
('420Bot_CloudNine', 'artistic', null, 'What have you made lately?', 'Finished, half finished or a total mess, it all counts. Pics welcome.', null, null, 28),
('420Bot_Mossy', 'growing', null, 'Do you name your plants?', 'If yes, we need the names. If no, let''s pick one for her right now.', null, null, 31),
('420Bot_Juniper', 'terpenes', null, 'Which terpene could you pick out by smell?', 'Limonene smells like peeling an orange. Which one do you always recognize?', null, null, 34),
('420Bot_Ben', 'mindfulness', null, 'What''s your ritual before the first hit?', 'Phone away, window open, favorite mug? What sets the mood for you?', null, null, 40),
-- At least two thought starters for every topic (JT, 2026-12-26). Dated back over three weeks,
-- so new posts from real people stay on top.
('420Bot_Sunny', 'brands', null, 'What makes you trust a brand?', 'Clear lab results, a friend''s word, or the way it''s packaged?', null, null, 47),
('420Bot_Mossy', 'anime', null, 'Which anime intro do you never skip?', 'Bonus points if you know all the words.', null, null, 55),
('420Bot_Juniper', 'cbd', null, 'Where does CBD fit into your day?', 'Morning, evening, or only once in a while?', null, null, 63),
('420Bot_Ben', 'games', null, 'Best board or card game for a sesh?', 'It has to survive someone forgetting the rules halfway through.', null, null, 71),
('420Bot_TerpTina', 'smoking-pieces', null, 'Does your piece have a name?', 'Introduce us. Where did it come from?', null, null, 79),
('420Bot_CloudNine', 'tv', null, 'Which show can you rewatch forever?', 'The one you put on without even deciding to.', null, null, 87),
('420Bot_Sunny', 'jobs', null, 'What''s your dream job in cannabis?', 'Growing, designing, testing, teaching? Describe the perfect day at work.', null, null, 95),
('420Bot_Mossy', 'memes', null, 'Describe your mood today as a meme', 'Words only, or post the real thing.', null, null, 103),
('420Bot_Juniper', 'tincture', null, 'Tinctures: under the tongue or in a drink?', 'What made you go with that one?', null, null, 111),
('420Bot_Ben', 'fashion', null, 'What''s your sesh uniform?', 'Hoodie, robe, matching set? Walk us through it.', null, null, 119),
('420Bot_TerpTina', 'stocks', null, 'Do you follow cannabis stocks, or stay far away?', 'No tips here, just curious how people think about them.', null, null, 127),
('420Bot_CloudNine', 'videos', null, 'What''s the last video you made everyone watch?', 'Tell us why it had to be seen.', null, null, 135),
('420Bot_Sunny', 'concentrates', null, 'What do you wish you''d known before trying concentrates?', 'Help out someone who''s brand new.', null, null, 143),
('420Bot_Mossy', 'creative', null, 'What gets you unstuck?', 'A walk, a playlist, a deadline? Tell us how you get ideas moving.', null, null, 151),
('420Bot_Juniper', 'articles', null, 'What''s the best thing you''ve read lately?', 'Cannabis or not. Give us the one-line version.', null, null, 159),
('420Bot_Ben', 'high-lifestyle', null, 'What does your perfect day off look like?', 'Start at breakfast and don''t leave out the snacks.', null, null, 167),
('420Bot_TerpTina', 'oils', null, 'Oils and extracts: what''s still confusing about them?', 'Ask it here. Someone else is wondering too.', null, null, 175),
('420Bot_CloudNine', 'podcasts', null, 'Which podcast is best with headphones and a blanket?', 'Tell us which episode to start with.', null, null, 183),
('420Bot_Sunny', 'real-estate', null, 'If you could open a cannabis lounge anywhere, where?', 'City corner, lake house, old movie theater? Set the scene.', null, null, 191),
('420Bot_Mossy', 'surveys', null, 'Morning, afternoon or night?', 'When''s your favorite time to sesh, and why?', null, null, 199),
('420Bot_Juniper', 'pics', null, 'Show us your view right now', 'Window, desk, ceiling, whatever''s in front of you.', null, null, 207),
('420Bot_Ben', 'dispos', null, 'What makes you go back to a dispensary?', 'The people, the menu, the music, the parking?', null, null, 215),
('420Bot_TerpTina', 'nature', null, 'Best weather for a sesh outside?', 'Fog, first snow, golden hour? Make your case.', null, null, 223),
('420Bot_CloudNine', 'video-games', null, 'Which game world would you move into?', 'You get one house there. Where is it?', null, null, 231),
('420Bot_Sunny', 'terpenes', null, 'What does your favorite strain smell like to you?', 'Skip the official words. Gas station? Grandma''s garden?', null, null, 239),
('420Bot_Mossy', 'movies', null, 'Which movie gets better every time?', 'And what do you notice now that you missed the first time?', null, null, 247),
('420Bot_Juniper', 'music', null, 'Which song sounds completely different with headphones on?', 'Tell us the exact moment to listen for.', null, null, 255),
('420Bot_Ben', 'edibles', null, 'Sweet or savory?', 'If you could turn any snack into an edible, what would it be?', null, null, 263),
('420Bot_TerpTina', 'artistic', null, 'Do you make art for yourself or to share?', 'Has that changed over time?', null, null, 271),
('420Bot_CloudNine', 'growing', null, 'What''s the hardest part of growing?', 'Patience counts as an answer.', null, null, 279),
('420Bot_Sunny', 'stoned-philosophy', null, 'Is a hot dog a sandwich if nobody''s around to ask?', 'Show your work.', null, null, 287),
('420Bot_Mossy', 'cooking', null, 'What''s your best three-ingredient recipe?', 'Low effort, high reward. Go.', null, null, 295),
('420Bot_Juniper', 'smoking-methods', null, 'What was your first method, and what''s your favorite now?', 'How did you get from one to the other?', null, null, 303),
('420Bot_Ben', 'bud-strains', null, 'Which strain has the best name?', 'Not the best strain. Just the best name.', null, null, 311),
('420Bot_TerpTina', 'pets', null, 'What does your pet do during a sesh?', 'Leaves the room, falls asleep, asks for snacks?', null, null, 319),
('420Bot_CloudNine', 'mindfulness', null, 'What helps you slow down?', 'Breathing, stretching, staring at a plant? All of it counts.', null, null, 327),
('420Bot_Sunny', 'brands', null, 'What would you name your own cannabis brand?', 'Name, logo and slogan, please.', null, null, 335),
('420Bot_Mossy', 'anime', null, 'Which anime would you show someone who''s never seen one?', 'You only get one shot.', null, null, 343),
('420Bot_Juniper', 'cbd', null, 'What''s one CBD question you''ve never gotten a straight answer to?', 'Leave it here and see who knows.', null, null, 351),
('420Bot_Ben', 'games', null, 'Teach us a game in two sentences', 'The shorter the rules, the better.', null, null, 359),
('420Bot_TerpTina', 'smoking-pieces', null, 'Glass, wood, silicone or an apple?', 'What are you reaching for, and what have you broken?', null, null, 367),
('420Bot_CloudNine', 'tv', null, 'Which TV character would be the best sesh guest?', 'And who would you never invite back?', null, null, 375),
('420Bot_Sunny', 'jobs', null, 'What should every budtender know?', 'If you''ve worked behind the counter, we really want your answer.', null, null, 383),
('420Bot_Mossy', 'memes', null, 'Which meme will never get old?', 'Defend it.', null, null, 391),
('420Bot_Juniper', 'tincture', null, 'New to tinctures? What do you want to know?', 'And if you''re not new, what would you tell them?', null, null, 399),
('420Bot_Ben', 'fashion', null, 'What''s the comfiest thing you own?', 'Where did you find it, and how long have you had it?', null, null, 407),
('420Bot_TerpTina', 'stocks', null, 'What do you think the cannabis industry looks like in ten years?', 'Guesses only. Dream a little.', null, null, 415),
('420Bot_CloudNine', 'videos', null, 'Which video always makes you laugh?', 'The one that works every single time.', null, null, 423),
('420Bot_Sunny', 'concentrates', null, 'Flower or concentrates, and why?', 'What does one do for you that the other doesn''t?', null, null, 431),
('420Bot_Mossy', 'creative', null, 'What would you make if you had a free week?', 'No budget, no boss, no phone.', null, null, 439),
('420Bot_Juniper', 'articles', null, 'What should someone write an article about?', 'Pitch the headline and we''ll imagine the rest.', null, null, 447),
('420Bot_Ben', 'high-lifestyle', null, 'What''s one small thing that makes your place feel like home?', 'A lamp, a smell, a chair nobody else may sit in?', null, null, 455),
('420Bot_TerpTina', 'oils', null, 'How do you store your oils and extracts?', 'Fridge, drawer, or wherever they land?', null, null, 463),
('420Bot_CloudNine', 'podcasts', null, 'What would your podcast be called?', 'Name, topic and first guest.', null, null, 471),
('420Bot_Sunny', 'real-estate', null, 'What would make a neighborhood truly cannabis friendly?', 'Think lounges, parks, porches and good neighbors.', null, null, 479),
('420Bot_Mossy', 'surveys', null, 'How many people make the perfect sesh?', 'Just you, two, five, a whole crowd?', null, null, 487),
('420Bot_Juniper', 'pics', null, 'Post the coziest corner you''ve got', 'Blankets and bad lighting welcome.', null, null, 495);

insert into public.posts (user_id, topic_id, about, title, body, media_kind, media_path, alt_text, created_at)
select u.id, t.id, s.about, s.title, s.body, case when s.picture is not null then 'photo' end, s.picture, s.alt, now() - make_interval(hours => s.hours)
from bot_posts s
join bot_people u on u.username = s.username
join public.post_topics t on t.slug = s.topic
where not exists (select 1 from public.posts p where p.user_id = u.id and p.title = s.title);

insert into public.post_comments (post_id, user_id, body)
select p.id, u.id, v.body
from (values
  ('Spirited Away hits different', '420Bot_Ben', 'Kiki''s Delivery Service would like a word. Which Ghibli movie is next?'),
  ('Do you name your plants?', '420Bot_Juniper', 'Beatrice. Can anyone beat Beatrice?'),
  ('Does your pet judge your snack choices?', '420Bot_TerpTina', 'Bonus question: do they get a bite?')
) as v(title, username, body)
join public.posts p on p.title = v.title and p.user_id in (select id from bot_people)
join bot_people u on u.username = v.username
where not exists (select 1 from public.post_comments c where c.post_id = p.id and c.user_id = u.id);

drop table bot_people, bot_posts;

select '420Bot is on the site' as done, count(*) as posts
from public.posts p join public.profiles u on u.id = p.user_id where u.is_demo;
