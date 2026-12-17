-- Access rules (row level security). Nobody can read or change anything
-- unless a rule below allows it.
--   Reference lists: anyone can read; only admins (service role) can change.
--   User data: signed-in users can read what the social features need,
--   and can only change their own rows.

alter table public.terpenes enable row level security;
alter table public.effects enable row level security;
alter table public.activities enable row level security;
alter table public.terpene_effects enable row level security;
alter table public.effect_activities enable row level security;
alter table public.strains enable row level security;
alter table public.strain_terpenes enable row level security;
alter table public.avatars enable row level security;
alter table public.profiles enable row level security;
alter table public.profile_picks enable row level security;
alter table public.strain_logs enable row level security;
alter table public.log_tags enable row level security;
alter table public.try_list enable row level security;
alter table public.friendships enable row level security;
alter table public.joint_points enable row level security;
alter table public.strain_comparisons enable row level security;

-- Reference lists ------------------------------------------------------------
create policy "Anyone can read terpenes" on public.terpenes for select to anon, authenticated using (true);
create policy "Anyone can read effects" on public.effects for select to anon, authenticated using (true);
create policy "Anyone can read activities" on public.activities for select to anon, authenticated using (true);
create policy "Anyone can read terpene effects" on public.terpene_effects for select to anon, authenticated using (true);
create policy "Anyone can read effect activities" on public.effect_activities for select to anon, authenticated using (true);
create policy "Anyone can read strains" on public.strains for select to anon, authenticated using (true);
create policy "Anyone can read strain terpenes" on public.strain_terpenes for select to anon, authenticated using (true);
create policy "Anyone can read avatars" on public.avatars for select to anon, authenticated using (true);

-- Profiles ---------------------------------------------------------------------
-- Birthdays stay private: other users can see every profile column except birthday.
revoke select on public.profiles from anon, authenticated;
grant select (id, username, display_name, avatar_id, city, state, created_at)
  on public.profiles to authenticated;

create policy "Signed-in users can read profiles" on public.profiles
  for select to authenticated using (true);
create policy "Users create their own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "Users update their own profile" on public.profiles
  for update to authenticated using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- Profile picks (Terpene Profile, favorite effects, activities, strains) ----
create policy "Signed-in users can read picks" on public.profile_picks
  for select to authenticated using (true);
create policy "Users manage their own picks" on public.profile_picks
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Strain logs and their tags -------------------------------------------------
create policy "Signed-in users can read logs" on public.strain_logs
  for select to authenticated using (true);
create policy "Users manage their own logs" on public.strain_logs
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "Signed-in users can read log tags" on public.log_tags
  for select to authenticated using (true);
create policy "Users tag their own logs" on public.log_tags
  for all to authenticated
  using (exists (select 1 from public.strain_logs l where l.id = log_id and l.user_id = (select auth.uid())))
  with check (exists (select 1 from public.strain_logs l where l.id = log_id and l.user_id = (select auth.uid())));

-- List To Try (private) ------------------------------------------------------
create policy "Users manage their own List To Try" on public.try_list
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check (
    (select auth.uid()) = user_id
    and (recommended_by is null or public.are_friends(user_id, recommended_by))
  );

-- Friendships ----------------------------------------------------------------
create policy "Users see their own friendships" on public.friendships
  for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));
create policy "Users send friend requests" on public.friendships
  for insert to authenticated
  with check ((select auth.uid()) = requester_id and status = 'pending');
create policy "Users accept requests sent to them" on public.friendships
  for update to authenticated
  using ((select auth.uid()) = addressee_id)
  with check ((select auth.uid()) = addressee_id);
create policy "Either friend can remove a friendship" on public.friendships
  for delete to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));

-- Joint Points -----------------------------------------------------------------
create policy "Signed-in users can read Joint Points" on public.joint_points
  for select to authenticated using (true);
create policy "Users give Joint Points as themselves" on public.joint_points
  for insert to authenticated
  with check (
    (select auth.uid()) = giver_id
    and not exists (select 1 from public.strain_logs l where l.id = log_id and l.user_id = giver_id)
  );
create policy "Users take back their own Joint Points" on public.joint_points
  for delete to authenticated using ((select auth.uid()) = giver_id);

-- Strain comparisons (private) -------------------------------------------------
create policy "Users manage their own comparisons" on public.strain_comparisons
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
