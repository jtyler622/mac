# Let's Sesh

A 21+ strain journal and social website built around each user's Terpene Profile
(their top 3 terpenes). Let's Sesh does not sell cannabis.

Phase 1 so far: milestone 1 (site foundation, database, reference data, 21+ age gate)
and milestone 2 (sign-up, email confirmation, sign-in and onboarding). See the Phase 1 build plan for the full roadmap.

## Stack

| Piece | Service |
| --- | --- |
| Website | Next.js 16 (App Router, TypeScript) |
| Database, logins, file storage | Supabase (Postgres) |
| Hosting | AWS Amplify Hosting |

## What's in here

| Path | What it is |
| --- | --- |
| `src/proxy.ts` | Sends every visitor to the age gate until they confirm they're 21+, keeps sign-ins fresh, and protects signed-in pages |
| `src/app/sign-up/`, `src/app/sign-in/` | Account creation and sign-in |
| `src/app/auth/` | The confirm-email link and sign-out |
| `src/app/onboarding/` | The 5-step setup: terpenes, feelings, activities, top strains, avatar |
| `src/app/age-check/` | The age gate page and the "come back when you're 21" page |
| `src/app/api/age-check/route.ts` | Checks the birthday and remembers the answer for 30 days |
| `src/lib/supabase/` | Ready-made Supabase connections for later milestones |
| `supabase/migrations/` | The 16 database tables and their access rules |
| `supabase/seed.sql` | Reference data, generated from `data/` |
| `data/reference.json` | Terpenes, effects, activities and the maps between them, from the spec |
| `data/strains.txt` | 7,418 strain names (no terpenes yet; that's a milestone 7 task) |
| `scripts/check-db.mjs` | Runs the database files against a throwaway Postgres and checks the rules |

## Run it locally

```bash
npm install
npm run dev          # http://localhost:3000
npm run db:check     # check the database files
npm run seed:generate  # rebuild supabase/seed.sql after editing data/
```

## Set up Supabase (one time)

1. Create a project at supabase.com.
2. **Database:** in SQL Editor, run each file in `supabase/migrations/` in order, then `supabase/seed.sql`.
   (Or, with the Supabase CLI: `supabase link`, `supabase db push`, then run the seed.)
3. **Keys:** copy `.env.example` to `.env.local` and fill in the project URL and the
   publishable key from Project Settings > API Keys. Add the same values to Amplify's
   environment variables. Never put the secret key in the site.
4. **Auth > URL Configuration:** set Site URL to the live address, and add
   `http://localhost:3000/**` and the Amplify address under Redirect URLs.
5. **Confirm-email link:** works with Supabase's default email, as long as the site's address is
   in Redirect URLs (step 4). Editing email templates needs custom SMTP (step 8). Once that's set up,
   the Confirm signup link can be changed to
   `{{ .SiteURL }}/auth/confirm?token_hash={{ .TokenHash }}&type=email&next=/onboarding`
   so the link also works when opened in a different browser.
6. **Auth > Sign In / Providers > Email:** keep "Confirm email" on. Set the minimum password length to 8.
7. **Robot check (optional until launch):** create a free Cloudflare Turnstile widget. Put its
   site key in `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, and its secret key in Supabase under
   Auth > Attack Protection > CAPTCHA (provider: Turnstile).
8. **Emails at launch:** Supabase's built-in email only sends a few messages an hour and its
   templates can't be edited. Before launch, connect Amazon SES (or another email sender) under
   Auth > SMTP Settings.

## Deploy on AWS Amplify

Connect this GitHub repo in the Amplify console. It detects Next.js and builds with `npm run build`.
The site is hidden from search engines until launch, and public launch waits until the
marketing campaign starts.

**Watch the monthly compute allowance.** Showing pages and building updates share one allowance
(on the free Basic plan, 5 CPU-hours a month). When it runs out, every page returns an empty 403
while files like `/favicon.ico` still load, and new pull requests and merges get no build until the
1st of the month or an upgrade. Check it under Amplify plan in the Amplify console, and group small
changes into one pull request, because every push to a pull request and every merge starts a build.
See [Pricing and spend limits](https://docs.aws.amazon.com/amplify/latest/userguide/pricing.html).

## Decisions baked into the data

- The terpene map uses words outside the 16 effects. They're matched like this:
  Uplifting to Euphoric, Soothing to Relief, Anti-stress to Anti-Anxiety, Pain relief to Anti-Pain,
  Energizing to Energetic, Sedative/Stoned to Sedative. Each terpene keeps its original wording for display.
- Activities from the sign-up list and the effect map are merged into 30 activities, 18 of them on the sign-up screen.
- Where the spec gives two colors for a terpene, the later one is used. Beta-Pinene isn't in the list; olive green is a stand-in.
- Terpenes vary by brand and batch, so `strain_terpenes` stores them per strain and brand.

## Picked for you

- `picked_for_you()` (`supabase/migrations/20261230000160_picked_for_you.sql`) suggests strains on the Strain Journal by
  plain matching rules: terpenes, feelings, ratings and ways of consuming. The points are listed at the top of that file.
- Other people's ratings and consumption methods are only used as totals, and a method count needs 3 or more people.

## Dougy, the 8-bit buddy

- `src/components/buddy/` draws him on every page with the top bar, except forms and live rooms. `motion.ts` is how he
  walks, runs, climbs and swings between clouds; `tips.ts` picks what he says, using the same matching as My Circle, Picked for you and
  Suggested friends. No AI is involved, and he never mentions how anyone consumes.
- He gives Joint Points of his own (`buddy_gifts`, in `20261230000180_dougy_points.sql` and `…190_dougy_likes_more.sql`):
  `buddy_visit` likes a member's own posts, logs and comments (about every 4.5 minutes, 3 to 5 a visit) and, all along,
  other members' that fit them (`buddy_match` is the one place that decides what fits); a trigger likes a
  member's first comment of the day; `buddy_every_page` rewards looking at every page (`PAGES` in `Buddy.tsx`); and
  `buddy_surprise` gives a couple of points now and then. Every limit is checked in the database. Change them, or untick `gives_points` to
  stop him, in Supabase > Table Editor > `buddy_settings`.
- Only the member he's with can tell that a point came from him; to everyone else, the person who got it included, it's
  an ordinary Joint Point (`20270102000320_quiet_buddy_points.sql`). The same goes for the other buddies.
- His pictures come from `python3 scripts/buddies/draw_dougy.py OUT_DIR` (needs Pillow and NumPy); copy `dougy.png` and
  `dougy-happy.png` to `public/buddies/`. The frame numbers in `motion.ts` must match the script.
- `motion.ts` also has his moods: he runs when he has a strong match, and sits scratching his head on pages with no
  clouds, with brand-new members and after 10 minutes without a tap. Taps on a button or link behind him go to it.
- He stays where he was when the page changes. `place.ts` keeps that for every buddy; a new one calls `lastPlace` and `keepPlace`.
- He moves for everyone, with Reduce Motion on too (JT's call); the rest of the site still follows that setting. **Stay put**
  and **Hide Dougy** are in his bubble and at the bottom of every page, and are remembered on the device (`settings.ts`).

- Buddies can be dragged. Each one has its own rules in its mover (`along`, `grab`, `drag`, `drop`, `nudge` in `mover.ts`):
  Dougy goes anywhere, Sheila anywhere in the water but only along the bottom in her shell, and the mountain slides to the
  spot at his own speed. **Move** in the bubble does the same with arrows, for people who can't drag. On a phone, up and
  down on a buddy that only moves along the bottom scrolls the page (`touch-action` in `buddy.css`).

## Quick logging and automatic ratings

- `/journal/new` asks for a package scan or a strain name, then one tap (Smoked, Smoking or Edible). New names are
  added to the list on their own, and a scan's brand, terpenes and lab report are saved with the entry; `?full=1` is the whole form.
- `check_ins` holds when to ask "How do you feel?" (5 minutes, 30 for an edible). "Smoked" opens the question
  right away, so its reminder only comes if it was left unanswered. The form starts with "How High Are You?". `CheckInPrompt` asks on any page
  once it's time.
- Notifications: a timer in Supabase (`ping_check_ins`, every minute, free) calls `/api/check-ins` only when one is due,
  and `public/sw.js` shows it. The keys and the timer's password live in `push_settings`, which members can't read;
  the site makes the keys itself on the first call, so there's nothing to set up in Amplify. iPhones only allow
  notifications once the site is on the Home Screen. Stop them all with `select cron.unschedule('check-ins')`.
- An entry with no hearts gets them from "Which Do You Like More?" picks (`place_log_auto`, `hearts_auto`). Hearts given
  by hand always win.

## Reports (moderators and admins only)

`/reports` shows what people reported in live seshes and on Posts, plus "Report a problem" and ban messages from
Contact Us. Database: `supabase/migrations/20261230000170_report_review.sql`, which also enforces who can see and do what.
Make someone a moderator in the SQL Editor:
`update public.profiles set role = 'moderator' where lower(username) = lower('their_username');`

## Sesh Rooms (live video)

- Video runs on LiveKit Cloud's free plan (about 5,000 person-minutes a month). Put `LIVEKIT_URL`,
  `LIVEKIT_API_KEY` and `LIVEKIT_API_SECRET` in Amplify's environment variables (server-side only).
- Database: `supabase/migrations/20261219000030_sesh_rooms.sql` (also creates the private
  `room-clips` storage bucket and turns on live updates for comments, pins and rooms).
- Free-tier guard: the room pages add up video minutes in `video_usage`; admins see the total on
  /rooms, and new rooms pause at 95% of `room_settings.monthly_minutes_cap`.
- Clips are recorded in each person's browser (no paid recording) and only appear on the host's
  profile after the host posts them. The nudity check (NSFWJS) runs on each person's own device.
