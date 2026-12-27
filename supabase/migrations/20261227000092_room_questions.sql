-- Rotating questions at the top of a live sesh (JT, 2026-12-27).
-- Each topic has its own questions. Everyone in the room sees the same one, and it changes every 5 minutes.
-- Anyone in the room can spend 5 Joint Points to move everyone on to the next question.
-- To add questions later: Supabase Table Editor -> room_questions -> Insert row (pick the topic_id, type the text).
-- Set active to false to hide one without deleting it.
-- Run after supabase-m9-comment-points-v2.sql (this file adds question skips to the points you have left).
-- Safe to run twice.

create table if not exists public.room_questions (
  id integer generated always as identity primary key,
  topic_id smallint not null references public.room_topics (id) on delete cascade,
  text text not null check (char_length(text) between 3 and 200),
  sort smallint not null default 0,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (topic_id, text)
);
create index if not exists room_questions_topic_idx on public.room_questions (topic_id) where active;
alter table public.room_questions enable row level security;
drop policy if exists "Signed-in people can read room questions" on public.room_questions;
create policy "Signed-in people can read room questions" on public.room_questions for select to authenticated using (active);
grant select on public.room_questions to authenticated;

insert into public.room_questions (topic_id, sort, text)
select t.id, v.sort, v.text
from (values
  ('Pics', 1, 'What''s a photo on your phone you''d never delete?'),
  ('Pics', 2, 'Show us the last picture you took. What''s the story?'),
  ('Pics', 3, 'What''s the best sunset you''ve ever caught on camera?'),
  ('Pics', 4, 'Phone camera or a real camera, and why?'),
  ('Pics', 5, 'What''s a picture that always makes you laugh?'),
  ('Pics', 6, 'Got a favorite photo of a friend? What was happening?'),
  ('Pics', 7, 'What do you love taking pictures of that most people walk past?'),
  ('Pics', 8, 'What''s the best photo you''ve taken on a trip?'),
  ('Pics', 9, 'What''s an old family photo you love?'),
  ('Pics', 10, 'If you could only keep 3 photos, which ones?'),
  ('Creative', 1, 'What are you making right now, or wish you were?'),
  ('Creative', 2, 'Where do your best ideas show up? Shower, walks, late at night?'),
  ('Creative', 3, 'What''s something you made that you''re proud of?'),
  ('Creative', 4, 'What creative thing did you love doing as a kid?'),
  ('Creative', 5, 'What gets you unstuck when you''re out of ideas?'),
  ('Creative', 6, 'Free weekend and supplies for anything: what would you make?'),
  ('Creative', 7, 'Whose work has been inspiring you lately?'),
  ('Creative', 8, 'Do you like making things alone or with other people?'),
  ('Creative', 9, 'What''s a project you started and still want to finish?'),
  ('Creative', 10, 'What''s a skill you''d learn tomorrow if it took no time at all?'),
  ('Smoking Pieces (Bongs, Bubblers, Bowls & Beyond)', 1, 'What''s the first piece you ever owned?'),
  ('Smoking Pieces (Bongs, Bubblers, Bowls & Beyond)', 2, 'Does your piece have a name? What''s the story?'),
  ('Smoking Pieces (Bongs, Bubblers, Bowls & Beyond)', 3, 'Glass, ceramic, wood or something else?'),
  ('Smoking Pieces (Bongs, Bubblers, Bowls & Beyond)', 4, 'What''s the coolest piece you''ve ever seen in person?'),
  ('Smoking Pieces (Bongs, Bubblers, Bowls & Beyond)', 5, 'How do you keep your glass clean? Any tricks?'),
  ('Smoking Pieces (Bongs, Bubblers, Bowls & Beyond)', 6, 'Have you ever bought a piece from a local glass artist?'),
  ('Smoking Pieces (Bongs, Bubblers, Bowls & Beyond)', 7, 'What''s a piece you broke and still miss?'),
  ('Smoking Pieces (Bongs, Bubblers, Bowls & Beyond)', 8, 'Bong, bubbler or bowl, and why?'),
  ('Smoking Pieces (Bongs, Bubblers, Bowls & Beyond)', 9, 'What makes a piece worth the money to you?'),
  ('Smoking Pieces (Bongs, Bubblers, Bowls & Beyond)', 10, 'If you could design your own piece, what would it look like?'),
  ('Artistic', 1, 'What kind of art do you like most?'),
  ('Artistic', 2, 'Who''s an artist everyone should know about?'),
  ('Artistic', 3, 'Has a piece of art ever stopped you in your tracks?'),
  ('Artistic', 4, 'Do you draw, paint or doodle? Show us something!'),
  ('Artistic', 5, 'What art is hanging on your walls right now?'),
  ('Artistic', 6, 'Museum art or street art?'),
  ('Artistic', 7, 'What album cover do you think is real art?'),
  ('Artistic', 8, 'If you could own any painting in the world, which one?'),
  ('Artistic', 9, 'What''s something you made as a kid that you still remember?'),
  ('Artistic', 10, 'What''s an art style you want to try?'),
  ('Videos', 1, 'What''s a video you''ve watched way too many times?'),
  ('Videos', 2, 'What''s the last video that made you laugh out loud?'),
  ('Videos', 3, 'Who''s a creator you''d recommend to everyone here?'),
  ('Videos', 4, 'Short videos or long ones?'),
  ('Videos', 5, 'What''s a video that taught you something useful?'),
  ('Videos', 6, 'Have you ever made a video you were proud of?'),
  ('Videos', 7, 'What''s the most relaxing video you know?'),
  ('Videos', 8, 'What rabbit hole did you fall into last?'),
  ('Videos', 9, 'What''s a classic internet video everyone should see once?'),
  ('Videos', 10, 'If you started a channel, what would it be about?'),
  ('Nature', 1, 'What''s your favorite place to be outside?'),
  ('Nature', 2, 'Beach, mountains, woods or desert?'),
  ('Nature', 3, 'What''s the best hike or walk you''ve ever done?'),
  ('Nature', 4, 'Have you ever seen wildlife up close? What was it?'),
  ('Nature', 5, 'What''s your favorite season, and why?'),
  ('Nature', 6, 'Sunrise or sunset?'),
  ('Nature', 7, 'Do you have plants at home? Which one''s your favorite?'),
  ('Nature', 8, 'What''s a place in nature you want to see someday?'),
  ('Nature', 9, 'What''s the best night sky you''ve ever seen?'),
  ('Nature', 10, 'What sound in nature do you love most?'),
  ('Stoned Philosophy', 1, 'Would you still be you if you were born in another century?'),
  ('Stoned Philosophy', 2, 'What''s something everyone believes that you''re not so sure about?'),
  ('Stoned Philosophy', 3, 'If you could get one true answer to anything, what would you ask?'),
  ('Stoned Philosophy', 4, 'Is a hot dog a sandwich? Defend your answer.'),
  ('Stoned Philosophy', 5, 'What do you think dreams are for?'),
  ('Stoned Philosophy', 6, 'Would you rather know the future or change the past?'),
  ('Stoned Philosophy', 7, 'What makes a friend a real friend?'),
  ('Stoned Philosophy', 8, 'Do you think there''s life out there? What''s it like?'),
  ('Stoned Philosophy', 9, 'If animals could talk, which one would be the funniest?'),
  ('Stoned Philosophy', 10, 'What''s a small thing that ended up changing your whole life?'),
  ('Surveys', 1, 'Quick poll: morning person or night owl?'),
  ('Surveys', 2, 'Everyone vote: pizza or tacos forever?'),
  ('Surveys', 3, 'Cats or dogs? Go around the room.'),
  ('Surveys', 4, 'Coffee, tea or neither?'),
  ('Surveys', 5, 'Joints, bowls or something else? Let''s see the split.'),
  ('Surveys', 6, 'Would you rather be able to fly or be invisible?'),
  ('Surveys', 7, 'Window seat or aisle?'),
  ('Surveys', 8, 'What''s the best snack to keep around? Everyone name one.'),
  ('Surveys', 9, 'Text or call?'),
  ('Surveys', 10, 'Beach trip or cabin in the woods? Vote!'),
  ('Podcasts', 1, 'What podcast are you listening to right now?'),
  ('Podcasts', 2, 'What''s one episode everyone should hear?'),
  ('Podcasts', 3, 'If you started a podcast, what would it be about?'),
  ('Podcasts', 4, 'Who would be your dream podcast guest?'),
  ('Podcasts', 5, 'Do you listen while doing something else, or just sit and listen?'),
  ('Podcasts', 6, 'Has a podcast ever changed your mind about something?'),
  ('Podcasts', 7, 'Funny podcasts or serious ones?'),
  ('Podcasts', 8, 'What''s a podcast you stopped listening to, and why?'),
  ('Podcasts', 9, 'Video podcasts or audio only?'),
  ('Podcasts', 10, 'If this room were a podcast, what would we call it?'),
  ('Smoking Methods (Vaporizers, Joints, Chillums, Apples etc)', 1, 'Joint, bowl, vape or something else? What''s your go-to?'),
  ('Smoking Methods (Vaporizers, Joints, Chillums, Apples etc)', 2, 'What''s the first way you ever tried it?'),
  ('Smoking Methods (Vaporizers, Joints, Chillums, Apples etc)', 3, 'Ever made an apple pipe? How did it go?'),
  ('Smoking Methods (Vaporizers, Joints, Chillums, Apples etc)', 4, 'Can you roll? Who taught you?'),
  ('Smoking Methods (Vaporizers, Joints, Chillums, Apples etc)', 5, 'Dry herb vape or carts? What do you like about it?'),
  ('Smoking Methods (Vaporizers, Joints, Chillums, Apples etc)', 6, 'What''s the strangest setup you''ve ever seen someone use?'),
  ('Smoking Methods (Vaporizers, Joints, Chillums, Apples etc)', 7, 'Papers or cones?'),
  ('Smoking Methods (Vaporizers, Joints, Chillums, Apples etc)', 8, 'What''s a way you tried once and never again?'),
  ('Smoking Methods (Vaporizers, Joints, Chillums, Apples etc)', 9, 'Does the way you smoke change the taste for you?'),
  ('Smoking Methods (Vaporizers, Joints, Chillums, Apples etc)', 10, 'What do you use when you''re out versus at home?'),
  ('Bud Strains', 1, 'What''s your all-time favorite strain?'),
  ('Bud Strains', 2, 'What strain do you wish you could find again?'),
  ('Bud Strains', 3, 'What''s the best strain name you''ve ever seen?'),
  ('Bud Strains', 4, 'What strain surprised you the most?'),
  ('Bud Strains', 5, 'Indica, sativa or hybrid, and does it matter to you?'),
  ('Bud Strains', 6, 'What strain do you pick for a movie night?'),
  ('Bud Strains', 7, 'What strain do you reach for when you want to get creative?'),
  ('Bud Strains', 8, 'Have you ever tried a strain just because of its name?'),
  ('Bud Strains', 9, 'What strain did you expect to love but didn''t?'),
  ('Bud Strains', 10, 'What strain do you want to try next?'),
  ('Terpenes', 1, 'Do you know your favorite terpene?'),
  ('Terpenes', 2, 'What smell do you look for when you pick flower?'),
  ('Terpenes', 3, 'Citrusy, piney, earthy or gassy?'),
  ('Terpenes', 4, 'Has learning about terpenes changed how you pick strains?'),
  ('Terpenes', 5, 'What''s the best-smelling flower you''ve ever had?'),
  ('Terpenes', 6, 'Do you notice the same smells in food or plants around you?'),
  ('Terpenes', 7, 'Lemon, lavender or black pepper: which smell do you like most?'),
  ('Terpenes', 8, 'Have you ever picked a strain just by how it smelled?'),
  ('Terpenes', 9, 'What smell do you not like at all?'),
  ('Terpenes', 10, 'What terpene are you curious about?'),
  ('Edibles', 1, 'What''s the best edible you''ve ever had?'),
  ('Edibles', 2, 'Gummies, chocolate, drinks or baked goods?'),
  ('Edibles', 3, 'Have you ever made your own edibles?'),
  ('Edibles', 4, 'What''s your funniest edible story?'),
  ('Edibles', 5, 'Sweet or savory edibles?'),
  ('Edibles', 6, 'What''s a flavor you wish someone would make?'),
  ('Edibles', 7, 'Do you have a favorite edible brand?'),
  ('Edibles', 8, 'What do you like doing while you wait for one to kick in?'),
  ('Edibles', 9, 'What''s your go-to edible for a movie night?'),
  ('Edibles', 10, 'What''s a vegan edible you love?'),
  ('Tincture', 1, 'Have you tried tinctures? What did you think?'),
  ('Tincture', 2, 'Under the tongue or in a drink?'),
  ('Tincture', 3, 'What do you like about tinctures compared to other ways?'),
  ('Tincture', 4, 'Flavored or plain?'),
  ('Tincture', 5, 'Is there a tincture brand you''d recommend?'),
  ('Tincture', 6, 'Who got you into tinctures?'),
  ('Tincture', 7, 'What''s the strangest thing you''ve mixed one into?'),
  ('Tincture', 8, 'Do you use them at night or during the day?'),
  ('Tincture', 9, 'CBD, THC or a mix?'),
  ('Tincture', 10, 'What''s one thing you''ve always wondered about tinctures?'),
  ('Concentrates & Distillates', 1, 'Wax, shatter, rosin or something else?'),
  ('Concentrates & Distillates', 2, 'Dab rig or a pen?'),
  ('Concentrates & Distillates', 3, 'What was your first dab like?'),
  ('Concentrates & Distillates', 4, 'Live resin or live rosin? Can you taste the difference?'),
  ('Concentrates & Distillates', 5, 'What''s the best concentrate you''ve had?'),
  ('Concentrates & Distillates', 6, 'Do you have a favorite concentrate brand?'),
  ('Concentrates & Distillates', 7, 'What tool could you not live without?'),
  ('Concentrates & Distillates', 8, 'Low temp or high temp?'),
  ('Concentrates & Distillates', 9, 'Have you ever seen rosin pressed in person?'),
  ('Concentrates & Distillates', 10, 'What''s a concentrate you want to try?'),
  ('Oils & Extracts', 1, 'What''s your favorite oil or extract?'),
  ('Oils & Extracts', 2, 'Have you ever made your own?'),
  ('Oils & Extracts', 3, 'Carts or full-spectrum oils?'),
  ('Oils & Extracts', 4, 'What do you look for on the label?'),
  ('Oils & Extracts', 5, 'What''s an extract that surprised you?'),
  ('Oils & Extracts', 6, 'Have you ever cooked with an infused oil?'),
  ('Oils & Extracts', 7, 'What brand do you trust most for oils?'),
  ('Oils & Extracts', 8, 'What''s the best-tasting oil you''ve had?'),
  ('Oils & Extracts', 9, 'What do you want to learn about how extracts are made?'),
  ('Oils & Extracts', 10, 'What''s an oil you''d never buy again?'),
  ('Cannabis Brands & Companies', 1, 'What brand do you trust most, and why?'),
  ('Cannabis Brands & Companies', 2, 'What brand has the best packaging?'),
  ('Cannabis Brands & Companies', 3, 'What''s a small brand more people should know about?'),
  ('Cannabis Brands & Companies', 4, 'What makes you stick with a brand?'),
  ('Cannabis Brands & Companies', 5, 'What brand let you down?'),
  ('Cannabis Brands & Companies', 6, 'If you started a brand, what would you call it?'),
  ('Cannabis Brands & Companies', 7, 'What brand is doing good things for its community?'),
  ('Cannabis Brands & Companies', 8, 'What''s the best brand merch you own?'),
  ('Cannabis Brands & Companies', 9, 'What do you wish brands did better?'),
  ('Cannabis Brands & Companies', 10, 'Local brands or the big names?'),
  ('Cannabis Stocks & NFT''s', 1, 'Do you follow any cannabis stocks?'),
  ('Cannabis Stocks & NFT''s', 2, 'What''s the wildest NFT you''ve ever seen?'),
  ('Cannabis Stocks & NFT''s', 3, 'Do you think cannabis companies will be huge on the stock market someday?'),
  ('Cannabis Stocks & NFT''s', 4, 'What news are you watching in the cannabis business?'),
  ('Cannabis Stocks & NFT''s', 5, 'Ever bought an NFT? Any regrets?'),
  ('Cannabis Stocks & NFT''s', 6, 'What company do you think is doing it right?'),
  ('Cannabis Stocks & NFT''s', 7, 'How do you think federal legalization would change things?'),
  ('Cannabis Stocks & NFT''s', 8, 'What''s a cannabis business idea you''d love to see?'),
  ('Cannabis Stocks & NFT''s', 9, 'Where do you get your cannabis business news?'),
  ('Cannabis Stocks & NFT''s', 10, 'What''s the biggest myth about the cannabis industry?'),
  ('Cannabis Job Openings', 1, 'What''s your dream job in cannabis?'),
  ('Cannabis Job Openings', 2, 'Has anyone here worked in a dispensary?'),
  ('Cannabis Job Openings', 3, 'Budtender, grower, brand or something else?'),
  ('Cannabis Job Openings', 4, 'What''s a cannabis job most people don''t know exists?'),
  ('Cannabis Job Openings', 5, 'What skill helps most in this industry?'),
  ('Cannabis Job Openings', 6, 'Is anyone hiring or looking right now?'),
  ('Cannabis Job Openings', 7, 'What was your first job ever?'),
  ('Cannabis Job Openings', 8, 'What''s the best advice you''ve gotten about job hunting?'),
  ('Cannabis Job Openings', 9, 'Would you rather work for a big company or a small shop?'),
  ('Cannabis Job Openings', 10, 'What would make a cannabis job worth it for you?'),
  ('Video Games', 1, 'What are you playing right now?'),
  ('Video Games', 2, 'What game could you play forever?'),
  ('Video Games', 3, 'What''s a game you think is underrated?'),
  ('Video Games', 4, 'Console, PC or phone?'),
  ('Video Games', 5, 'What''s the first game you ever loved?'),
  ('Video Games', 6, 'Who wants to play something together after this?'),
  ('Video Games', 7, 'What game has the best music?'),
  ('Video Games', 8, 'Solo games or multiplayer?'),
  ('Video Games', 9, 'Has a game ever made you cry?'),
  ('Video Games', 10, 'What game are you waiting for?'),
  ('Games', 1, 'What''s your favorite board game?'),
  ('Games', 2, 'Card games or board games?'),
  ('Games', 3, 'Who''s the most competitive person you know?'),
  ('Games', 4, 'What game do you always win?'),
  ('Games', 5, 'Want to do a quick round of Would You Rather?'),
  ('Games', 6, 'What''s a party game everyone should know?'),
  ('Games', 7, 'Chess or checkers?'),
  ('Games', 8, 'What game did your family play growing up?'),
  ('Games', 9, 'Have you ever made up your own game?'),
  ('Games', 10, 'Puzzles: love them or hate them?'),
  ('Articles', 1, 'What''s the best article you''ve read lately?'),
  ('Articles', 2, 'Where do you get your news?'),
  ('Articles', 3, 'What''s something you read that changed your mind?'),
  ('Articles', 4, 'Long reads or quick ones?'),
  ('Articles', 5, 'What topic could you read about forever?'),
  ('Articles', 6, 'What''s an article everyone here should read?'),
  ('Articles', 7, 'What headline made you laugh this week?'),
  ('Articles', 8, 'How do you check if something you read online is true?'),
  ('Articles', 9, 'What site or magazine do you always go back to?'),
  ('Articles', 10, 'What should someone write an article about?'),
  ('Growing', 1, 'Do you grow, or want to?'),
  ('Growing', 2, 'Indoor or outdoor?'),
  ('Growing', 3, 'What was your first grow like?'),
  ('Growing', 4, 'What''s the biggest mistake you made growing?'),
  ('Growing', 5, 'Soil, coco or hydro?'),
  ('Growing', 6, 'What strain was easiest for you to grow?'),
  ('Growing', 7, 'What''s one tip you''d give a first-time grower?'),
  ('Growing', 8, 'Do you name your plants?'),
  ('Growing', 9, 'What other plants do you grow?'),
  ('Growing', 10, 'What''s harvest day like for you?'),
  ('Memes', 1, 'What''s the meme you send the most?'),
  ('Memes', 2, 'What meme makes you laugh no matter what?'),
  ('Memes', 3, 'What''s the best meme from this year?'),
  ('Memes', 4, 'Show us a meme that describes you right now.'),
  ('Memes', 5, 'What''s an old meme that deserves a comeback?'),
  ('Memes', 6, 'Who sends you the best memes?'),
  ('Memes', 7, 'What''s a meme you didn''t get at first?'),
  ('Memes', 8, 'What meme do you think is overrated?'),
  ('Memes', 9, 'Make a meme about this room. Go!'),
  ('Memes', 10, 'What''s the oldest meme you remember?'),
  ('Anime', 1, 'What anime are you watching right now?'),
  ('Anime', 2, 'What anime would you show someone who''s never watched one?'),
  ('Anime', 3, 'Sub or dub?'),
  ('Anime', 4, 'Who''s your favorite character ever?'),
  ('Anime', 5, 'What anime has the best opening song?'),
  ('Anime', 6, 'Has an anime ever made you cry?'),
  ('Anime', 7, 'Which anime world would you want to live in?'),
  ('Anime', 8, 'What''s an underrated anime?'),
  ('Anime', 9, 'Manga first or anime first?'),
  ('Anime', 10, 'What anime are you waiting for?'),
  ('Music', 1, 'What song is stuck in your head right now?'),
  ('Music', 2, 'What''s your go-to album for a sesh?'),
  ('Music', 3, 'Who would you love to see live?'),
  ('Music', 4, 'What''s the best concert you''ve ever been to?'),
  ('Music', 5, 'What song always puts you in a good mood?'),
  ('Music', 6, 'What genre do you love that surprises people?'),
  ('Music', 7, 'Do you play an instrument?'),
  ('Music', 8, 'What album would you take to a desert island?'),
  ('Music', 9, 'What''s a song everyone should hear once?'),
  ('Music', 10, 'If we made a playlist for this room, what goes first?'),
  ('Pets', 1, 'Do you have pets? Introduce them!'),
  ('Pets', 2, 'What''s the funniest thing your pet does?'),
  ('Pets', 3, 'What''s the best pet name you''ve heard?'),
  ('Pets', 4, 'Dog, cat or something else?'),
  ('Pets', 5, 'What pet did you have growing up?'),
  ('Pets', 6, 'Where does your pet like to hang out while you''re chilling?'),
  ('Pets', 7, 'What pet would you love to have someday?'),
  ('Pets', 8, 'Is your pet a rescue? What''s their story?'),
  ('Pets', 9, 'What''s your pet''s favorite toy?'),
  ('Pets', 10, 'If your pet could talk, what would they say first?'),
  ('Cooking/Baking', 1, 'What''s your favorite thing to cook?'),
  ('Cooking/Baking', 2, 'What''s the best late-night snack you can make in 5 minutes?'),
  ('Cooking/Baking', 3, 'What dish are you known for?'),
  ('Cooking/Baking', 4, 'Sweet or savory?'),
  ('Cooking/Baking', 5, 'What''s a recipe you''d pass down?'),
  ('Cooking/Baking', 6, 'What''s the best plant-based meal you''ve ever had?'),
  ('Cooking/Baking', 7, 'What''s a kitchen fail you still laugh about?'),
  ('Cooking/Baking', 8, 'Baking or cooking?'),
  ('Cooking/Baking', 9, 'What''s one ingredient you put in everything?'),
  ('Cooking/Baking', 10, 'What should we all try making this week?'),
  ('Movies', 1, 'What''s a movie you can watch over and over?'),
  ('Movies', 2, 'What''s the best movie you''ve seen this year?'),
  ('Movies', 3, 'What''s a movie everyone loves that you don''t?'),
  ('Movies', 4, 'What''s the best movie to watch with friends?'),
  ('Movies', 5, 'Comedy, horror or something else?'),
  ('Movies', 6, 'What''s a movie that blew your mind?'),
  ('Movies', 7, 'Who''s your favorite actor?'),
  ('Movies', 8, 'What movie has the best soundtrack?'),
  ('Movies', 9, 'Theater or couch?'),
  ('Movies', 10, 'What should we all watch next?'),
  ('TV', 1, 'What show are you watching right now?'),
  ('TV', 2, 'What show would you rewatch from the very start?'),
  ('TV', 3, 'What''s a show that ended too soon?'),
  ('TV', 4, 'What''s your comfort show?'),
  ('TV', 5, 'Binge it or one episode at a time?'),
  ('TV', 6, 'What''s the best TV finale ever?'),
  ('TV', 7, 'Which show''s characters would you want to hang out with?'),
  ('TV', 8, 'What show do you tell everyone to watch?'),
  ('TV', 9, 'What''s a show you gave up on?'),
  ('TV', 10, 'Cartoons count: what''s your favorite?'),
  ('Mindfulness', 1, 'What helps you slow down after a long day?'),
  ('Mindfulness', 2, 'Have you ever tried meditating? How did it go?'),
  ('Mindfulness', 3, 'What''s something small that made you smile today?'),
  ('Mindfulness', 4, 'What are you grateful for right now?'),
  ('Mindfulness', 5, 'Where do you feel the most calm?'),
  ('Mindfulness', 6, 'Do you journal? What do you write about?'),
  ('Mindfulness', 7, 'What''s a habit that''s helped you lately?'),
  ('Mindfulness', 8, 'How do you reset when you''re stressed?'),
  ('Mindfulness', 9, 'What''s something you''re ready to let go of?'),
  ('Mindfulness', 10, 'Let''s all take one deep breath. How''s everyone doing?'),
  ('High LifeStyle', 1, 'What does a perfect day off look like for you?'),
  ('High LifeStyle', 2, 'What''s your favorite thing to do on a lazy Sunday?'),
  ('High LifeStyle', 3, 'Where''s your favorite spot to chill?'),
  ('High LifeStyle', 4, 'What''s something you treat yourself to?'),
  ('High LifeStyle', 5, 'How do you wind down at night?'),
  ('High LifeStyle', 6, 'Who''s your favorite person to hang out with?'),
  ('High LifeStyle', 7, 'What''s the best trip you''ve ever taken?'),
  ('High LifeStyle', 8, 'How do you set up your space to relax?'),
  ('High LifeStyle', 9, 'What''s something you''re looking forward to?'),
  ('High LifeStyle', 10, 'What''s a goal you''re working on this year?'),
  ('Fashion', 1, 'What''s your favorite thing you''re wearing right now?'),
  ('Fashion', 2, 'Describe your style in three words.'),
  ('Fashion', 3, 'What''s an outfit you''ll never get rid of?'),
  ('Fashion', 4, 'Thrift store or new?'),
  ('Fashion', 5, 'What''s the best piece of merch you own?'),
  ('Fashion', 6, 'Whose style do you love?'),
  ('Fashion', 7, 'What trend do you hope comes back?'),
  ('Fashion', 8, 'What trend should go away?'),
  ('Fashion', 9, 'Comfy or dressed up?'),
  ('Fashion', 10, 'What''s your favorite pair of shoes?')
) as v (topic, sort, text)
join public.room_topics t on t.name = v.topic
on conflict (topic_id, text) do nothing;

-- Where each room is in its list. The step goes up by 1 every 5 minutes after question_at.
alter table public.sesh_rooms add column if not exists question_offset integer not null default 0;
alter table public.sesh_rooms add column if not exists question_at timestamptz not null default now();

-- Every paid skip, so the points come off what's left.
create table if not exists public.room_question_skips (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.sesh_rooms (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  price integer not null check (price >= 0),
  created_at timestamptz not null default now()
);
create index if not exists room_question_skips_user_idx on public.room_question_skips (user_id);
alter table public.room_question_skips enable row level security;
revoke all on public.room_question_skips from anon, authenticated;

-- The question the room is on now. Each room gets its own shuffle of the topic's questions.
create or replace function public.room_question(room uuid)
returns table (question text, step integer, total integer, next_at timestamptz)
language plpgsql stable security definer set search_path = '' as $$
declare
  r record;
  n integer;
  s integer;
begin
  if auth.uid() is null or not public.can_see_room(room) then return; end if;
  select x.topic_id, x.question_offset, x.question_at into r from public.sesh_rooms x where x.id = room;
  if not found then return; end if;
  select count(*) into n from public.room_questions q where q.topic_id = r.topic_id and q.active;
  if n = 0 then return; end if;
  s := r.question_offset + greatest(0, floor(extract(epoch from now() - r.question_at) / 300))::integer;
  return query
    select q.text, s, n, r.question_at + make_interval(secs => (s - r.question_offset + 1) * 300)
    from public.room_questions q
    where q.topic_id = r.topic_id and q.active
    order by md5(room::text || q.id::text)
    offset (s % n) limit 1;
end;
$$;
revoke execute on function public.room_question(uuid) from public, anon;
grant execute on function public.room_question(uuid) to authenticated;

-- 5 Joint Points: everyone moves on to the next question and its 5 minutes start over.
-- seen_step is the step the person tapped on. If the question already changed, nothing is charged,
-- so a double tap or two people tapping at once only costs one skip.
-- Returns 'ok', 'moved' (already changed, nothing charged) or 'short:<points still needed>'.
create or replace function public.skip_room_question(room uuid, seen_step integer)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  price constant integer := 5;
  r record;
  s integer;
  bal integer;
begin
  if uid is null or not public.can_see_room(room) then raise exception 'You''re not in this room'; end if;
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 42));
  select x.question_offset, x.question_at into r from public.sesh_rooms x
    where x.id = room and x.status = 'live' for update;
  if not found then raise exception 'This Sesh Room has ended'; end if;
  s := r.question_offset + greatest(0, floor(extract(epoch from now() - r.question_at) / 300))::integer;
  if s <> seen_step then return 'moved'; end if;
  select balance into bal from public.my_points();
  if bal < price then return 'short:' || (price - bal); end if;
  insert into public.room_question_skips (room_id, user_id, price) values (room, uid, price);
  update public.sesh_rooms set question_offset = s + 1, question_at = now() where id = room;
  return 'ok';
end;
$$;
revoke execute on function public.skip_room_question(uuid, integer) from public, anon;
grant execute on function public.skip_room_question(uuid, integer) to authenticated;

-- Points left = earned - Points Place buys - extra time - question skips.
create or replace function public.my_points()
returns table (earned integer, spent integer, balance integer)
language sql stable security definer set search_path = '' as $$
  with e as (select public.points_earned(auth.uid()) as n),
  s as (
    select (select coalesce(sum(price), 0) from public.point_purchases where user_id = auth.uid())
         + (select coalesce(sum(price), 0) from public.room_extensions where user_id = auth.uid())
         + (select coalesce(sum(price), 0) from public.room_question_skips where user_id = auth.uid()) as n
  )
  select e.n, s.n::integer, (e.n - s.n)::integer from e, s;
$$;
revoke execute on function public.my_points() from public, anon;
grant execute on function public.my_points() to authenticated;

notify pgrst, 'reload schema';
