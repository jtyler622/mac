-- Profile creation, step 1: how someone likes to consume (JT, 2026-12-29).
-- Private to each user: it feeds recommendations and never shows on their page.
create table if not exists public.user_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  consumption_methods text[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint user_preferences_methods_check check (
    consumption_methods <@ array['bowl', 'pipe', 'roll', 'dab', 'edible', 'vape', 'unsure']::text[]
    and cardinality(consumption_methods) <= 7
  )
);
alter table public.user_preferences enable row level security;
drop policy if exists "Users manage their own preferences" on public.user_preferences;
create policy "Users manage their own preferences" on public.user_preferences
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.user_preferences from anon, authenticated;
grant select, insert, update, delete on public.user_preferences to authenticated;
