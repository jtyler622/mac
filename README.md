# Let's Sesh

A 21+ strain journal and social website built around each user's Terpene Profile
(their top 3 terpenes). Let's Sesh does not sell cannabis.

This is Phase 1, milestone 1: the site foundation, the database structure, the
reference data, and the 21+ age gate. See the Phase 1 build plan for the full roadmap.

## Stack

| Piece | Service |
| --- | --- |
| Website | Next.js 16 (App Router, TypeScript) |
| Database, logins, file storage | Supabase (Postgres) |
| Hosting | AWS Amplify Hosting |

## What's in here

| Path | What it is |
| --- | --- |
| `src/proxy.ts` | Sends every visitor to the age gate until they confirm they're 21+ |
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

1. Create a free project at supabase.com.
2. In the SQL editor, run the two files in `supabase/migrations/` in order, then `supabase/seed.sql`.
   Or, with the Supabase CLI: `supabase link` then `supabase db push` and run the seed.
3. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key
   from Project Settings > API Keys. Add the same two values to Amplify's environment variables.

## Deploy on AWS Amplify

Connect this GitHub repo in the Amplify console. It detects Next.js and builds with `npm run build`.
The site is hidden from search engines until launch, and public launch waits until the
marketing campaign starts.

## Decisions baked into the data

- The terpene map uses words outside the 16 effects. They're matched like this:
  Uplifting to Euphoric, Soothing to Relief, Anti-stress to Anti-Anxiety, Pain relief to Anti-Pain,
  Energizing to Energetic, Sedative/Stoned to Sedative. Each terpene keeps its original wording for display.
- Activities from the sign-up list and the effect map are merged into 30 activities, 18 of them on the sign-up screen.
- Where the spec gives two colors for a terpene, the later one is used. Beta-Pinene has no color yet.
- Terpenes vary by brand and batch, so `strain_terpenes` stores them per strain and brand.
