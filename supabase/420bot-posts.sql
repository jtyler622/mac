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
('420Bot_Ben', 'mindfulness', null, 'What''s your ritual before the first hit?', 'Phone away, window open, favorite mug? What sets the mood for you?', null, null, 40);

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
