-- Fix (JT, 2026-12-18): "Change your picks" allows 6 activities, but the table
-- only allowed activity ranks 1 to 5, so saving a 6th failed with
-- 'violates check constraint "profile_picks_check"'. Same rule, with 6.
alter table public.profile_picks drop constraint if exists profile_picks_check;
alter table public.profile_picks add constraint profile_picks_check check (
  (kind = 'terpene' and terpene_id is not null and num_nonnulls(effect_id, activity_id, strain_id) = 0 and rank between 1 and 3)
  or (kind = 'effect' and effect_id is not null and num_nonnulls(terpene_id, activity_id, strain_id) = 0 and rank between 1 and 3)
  or (kind = 'activity' and activity_id is not null and num_nonnulls(terpene_id, effect_id, strain_id) = 0 and rank between 1 and 6)
  or (kind = 'favorite_strain' and strain_id is not null and num_nonnulls(terpene_id, effect_id, activity_id) = 0 and rank between 1 and 3)
);
