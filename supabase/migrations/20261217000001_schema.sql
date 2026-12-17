-- Let's Sesh Phase 1 database structure.
-- 16 tables: 8 reference lists (same for everyone) and 8 tables of user data.
-- Passwords, emails and email confirmation live in Supabase Auth (auth.users),
-- never in these tables.

-- ---------------------------------------------------------------------------
-- Shared types
-- ---------------------------------------------------------------------------
create type public.strain_type as enum ('indica', 'sativa', 'hybrid');
create type public.pick_kind as enum ('terpene', 'effect', 'activity', 'favorite_strain');
create type public.pick_source as enum ('picked', 'from_effects', 'from_logs');
create type public.tag_kind as enum ('terpene', 'effect', 'activity');
create type public.data_source as enum ('import', 'user', 'scan');
create type public.friendship_status as enum ('pending', 'accepted');

-- ---------------------------------------------------------------------------
-- Reference lists
-- ---------------------------------------------------------------------------
create table public.terpenes (
  id smallint generated always as identity primary key,
  name text not null unique,
  effect_words text not null default '',      -- the spec's original wording, for display
  smells text[] not null default '{}',
  color text,                                 -- color name from the spec's color map
  onboarding boolean not null default false   -- shown on the sign-up terpene picker
);

create table public.effects (
  id smallint generated always as identity primary key,
  name text not null unique
);

create table public.activities (
  id smallint generated always as identity primary key,
  name text not null unique,
  onboarding boolean not null default false   -- shown on the sign-up activity picker
);

create table public.terpene_effects (
  terpene_id smallint not null references public.terpenes (id) on delete cascade,
  effect_id smallint not null references public.effects (id) on delete cascade,
  primary key (terpene_id, effect_id)
);

create table public.effect_activities (
  effect_id smallint not null references public.effects (id) on delete cascade,
  activity_id smallint not null references public.activities (id) on delete cascade,
  primary key (effect_id, activity_id)
);

create table public.strains (
  id bigint generated always as identity primary key,
  name text not null,
  type public.strain_type,
  created_at timestamptz not null default now()
);
create unique index strains_name_key on public.strains (lower(name));

-- Terpenes vary by brand and harvest batch, so they are stored per strain
-- and brand. brand is null for a general entry that applies to any brand.
create table public.strain_terpenes (
  id bigint generated always as identity primary key,
  strain_id bigint not null references public.strains (id) on delete cascade,
  brand text,
  terpene_id smallint not null references public.terpenes (id) on delete cascade,
  source public.data_source not null default 'user',
  log_count integer not null default 0,
  updated_at timestamptz not null default now(),
  unique nulls not distinct (strain_id, brand, terpene_id)
);

create table public.avatars (
  id smallint generated always as identity primary key,
  name text not null unique,
  image_path text not null           -- path in Supabase Storage or the public folder
);

-- ---------------------------------------------------------------------------
-- User data
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null check (username ~ '^[A-Za-z0-9_.]{3,24}$'),
  display_name text not null check (char_length(display_name) between 1 and 60),
  birthday date not null,
  avatar_id smallint references public.avatars (id) on delete set null,
  city text,
  state text,
  created_at timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (lower(username));

-- Every user must be 21 or older. Checked by a trigger because "today" changes.
create function public.enforce_age_21() returns trigger
language plpgsql as $$
begin
  if new.birthday > (current_date - interval '21 years')::date then
    raise exception 'Let''s Sesh is for people 21 and older';
  end if;
  return new;
end;
$$;

create trigger profiles_age_21
  before insert or update of birthday on public.profiles
  for each row execute function public.enforce_age_21();

-- Onboarding picks. The Terpene Profile is the user's terpene picks, rank 1 to 3.
-- Limits from the spec: 3 terpenes, 3 effects, 5 activities, 3 favorite strains.
create table public.profile_picks (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind public.pick_kind not null,
  terpene_id smallint references public.terpenes (id) on delete cascade,
  effect_id smallint references public.effects (id) on delete cascade,
  activity_id smallint references public.activities (id) on delete cascade,
  strain_id bigint references public.strains (id) on delete cascade,
  rank smallint not null,
  source public.pick_source not null default 'picked',
  updated_at timestamptz not null default now(),
  unique (user_id, kind, rank),
  check (
    (kind = 'terpene' and terpene_id is not null and num_nonnulls(effect_id, activity_id, strain_id) = 0 and rank between 1 and 3)
    or (kind = 'effect' and effect_id is not null and num_nonnulls(terpene_id, activity_id, strain_id) = 0 and rank between 1 and 3)
    or (kind = 'activity' and activity_id is not null and num_nonnulls(terpene_id, effect_id, strain_id) = 0 and rank between 1 and 5)
    or (kind = 'favorite_strain' and strain_id is not null and num_nonnulls(terpene_id, effect_id, activity_id) = 0 and rank between 1 and 3)
  )
);

create table public.strain_logs (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  strain_id bigint not null references public.strains (id),
  brand text,
  dispensary_name text,
  dispensary_city text,
  dispensary_state text,
  logged_on date not null default current_date,
  type public.strain_type,
  notes text check (char_length(notes) <= 2000),
  hearts smallint check (hearts between 1 and 5),
  created_at timestamptz not null default now()
);
create index strain_logs_user_idx on public.strain_logs (user_id, logged_on desc);
create index strain_logs_recent_idx on public.strain_logs (logged_on desc);
create index strain_logs_strain_idx on public.strain_logs (strain_id, logged_on desc);

-- Terpenes, effects and activities on each log.
create table public.log_tags (
  id bigint generated always as identity primary key,
  log_id bigint not null references public.strain_logs (id) on delete cascade,
  kind public.tag_kind not null,
  terpene_id smallint references public.terpenes (id) on delete cascade,
  effect_id smallint references public.effects (id) on delete cascade,
  activity_id smallint references public.activities (id) on delete cascade,
  check (
    (kind = 'terpene' and terpene_id is not null and num_nonnulls(effect_id, activity_id) = 0)
    or (kind = 'effect' and effect_id is not null and num_nonnulls(terpene_id, activity_id) = 0)
    or (kind = 'activity' and activity_id is not null and num_nonnulls(terpene_id, effect_id) = 0)
  )
);
create unique index log_tags_unique on public.log_tags (log_id, kind, coalesce(terpene_id, effect_id, activity_id));
create index log_tags_terpene_idx on public.log_tags (terpene_id) where kind = 'terpene';

create table public.try_list (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  strain_id bigint not null references public.strains (id) on delete cascade,
  recommended_by uuid references public.profiles (id) on delete set null,
  added_at timestamptz not null default now(),
  unique (user_id, strain_id)
);

-- Logging a strain removes it from the user's List To Try.
create function public.remove_logged_from_try_list() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.try_list
  where user_id = new.user_id and strain_id = new.strain_id;
  return new;
end;
$$;

create trigger strain_logs_clear_try_list
  after insert on public.strain_logs
  for each row execute function public.remove_logged_from_try_list();

create table public.friendships (
  requester_id uuid not null references public.profiles (id) on delete cascade,
  addressee_id uuid not null references public.profiles (id) on delete cascade,
  status public.friendship_status not null default 'pending',
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
-- Only one friendship per pair, whoever asked first.
create unique index friendships_pair_key on public.friendships
  (least(requester_id, addressee_id), greatest(requester_id, addressee_id));

create table public.joint_points (
  giver_id uuid not null references public.profiles (id) on delete cascade,
  log_id bigint not null references public.strain_logs (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (giver_id, log_id)
);
create index joint_points_log_idx on public.joint_points (log_id);

-- "Which Do You Like More" answers (stretch goal in milestone 4).
create table public.strain_comparisons (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  winner_log_id bigint not null references public.strain_logs (id) on delete cascade,
  loser_log_id bigint not null references public.strain_logs (id) on delete cascade,
  created_at timestamptz not null default now(),
  check (winner_log_id <> loser_log_id)
);

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------
create function public.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.friendships f
    where f.status = 'accepted'
      and least(f.requester_id, f.addressee_id) = least(a, b)
      and greatest(f.requester_id, f.addressee_id) = greatest(a, b)
  );
$$;
