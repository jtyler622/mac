-- Milestone 7: the desktop ad slot and @-mentioning friends in a log.

-- ---------------------------------------------------------------------------
-- Ads
-- ---------------------------------------------------------------------------
-- One row per ad. Add and turn ads on and off in the Supabase Table Editor (or SQL).
-- Sizes follow the IAB standard units the slot can hold; anything bigger is refused.
create table if not exists public.ads (
  id bigint generated always as identity primary key,
  advertiser text not null check (char_length(advertiser) between 1 and 120),
  image_url text not null check (image_url ~ '^https://' and char_length(image_url) <= 500),
  link_url text not null check (link_url ~ '^https://' and char_length(link_url) <= 500),
  alt_text text not null check (char_length(alt_text) between 3 and 200),
  width integer not null,
  height integer not null,
  starts_on date not null default current_date,
  ends_on date,
  weight integer not null default 1 check (weight between 1 and 10),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  -- Medium rectangle, half page and wide skyscraper.
  check ((width, height) in ((300, 250), (300, 600), (160, 600))),
  check (ends_on is null or ends_on >= starts_on)
);
alter table public.ads enable row level security;
drop policy if exists "Anyone can see running ads" on public.ads;
create policy "Anyone can see running ads" on public.ads
  for select to anon, authenticated
  using (active and starts_on <= current_date and (ends_on is null or ends_on >= current_date));
grant select on public.ads to anon, authenticated;

-- Daily views and clicks per ad, to show advertisers what they got.
create table if not exists public.ad_stats (
  ad_id bigint not null references public.ads (id) on delete cascade,
  day date not null default current_date,
  views integer not null default 0,
  clicks integer not null default 0,
  primary key (ad_id, day)
);
alter table public.ad_stats enable row level security;
-- No policies: only the counter below (and the SQL editor) can touch it.

create or replace function public.count_ad(ad bigint, what text)
returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if what not in ('view', 'click') then return; end if;
  if not exists (select 1 from public.ads a where a.id = ad and a.active) then return; end if;
  insert into public.ad_stats as s (ad_id, day, views, clicks)
  values (ad, current_date, (what = 'view')::integer, (what = 'click')::integer)
  on conflict (ad_id, day) do update
    set views = s.views + excluded.views, clicks = s.clicks + excluded.clicks;
end;
$$;
revoke execute on function public.count_ad(bigint, text) from public;
grant execute on function public.count_ad(bigint, text) to anon, authenticated;

-- ---------------------------------------------------------------------------
-- @-mentions
-- ---------------------------------------------------------------------------
-- Who a log mentions. Filled in by the trigger below from "@username" in the notes,
-- and only for friends of the person who wrote the log.
create table if not exists public.log_mentions (
  log_id bigint not null references public.strain_logs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (log_id, user_id)
);
create index if not exists log_mentions_user_idx on public.log_mentions (user_id, created_at desc);
alter table public.log_mentions enable row level security;
drop policy if exists "Signed-in users can read mentions" on public.log_mentions;
create policy "Signed-in users can read mentions" on public.log_mentions
  for select to authenticated using (true);
grant select on public.log_mentions to authenticated;

create or replace function public.sync_log_mentions()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  handles text[] := array(
    select distinct lower(rtrim(x[1], '.'))
    from regexp_matches(coalesce(new.notes, ''), '@([A-Za-z0-9_.]{3,24})', 'g') as x
  );
begin
  delete from public.log_mentions m
  where m.log_id = new.id
    and not exists (select 1 from public.profiles p where p.id = m.user_id and lower(p.username) = any(handles));
  insert into public.log_mentions (log_id, user_id)
  select new.id, p.id
  from public.profiles p
  where lower(p.username) = any(handles)
    and p.id <> new.user_id
    and public.are_friends(p.id, new.user_id)
  limit 10
  on conflict do nothing;
  return new;
end;
$$;
drop trigger if exists strain_logs_mentions on public.strain_logs;
create trigger strain_logs_mentions
  after insert or update of notes on public.strain_logs
  for each row execute function public.sync_log_mentions();

-- Logs that mention me, newest first, for the "Mentioned you" row on the Feed.
create or replace function public.my_mentions(max_results integer default 12)
returns setof public.log_cards
language sql stable security definer set search_path = '' as $$
  select c.*
  from public.log_mentions m
  join public.log_cards c on c.log_id = m.log_id
  where m.user_id = auth.uid()
  order by m.created_at desc
  limit greatest(1, least(coalesce(max_results, 12), 50));
$$;
revoke execute on function public.my_mentions(integer) from public, anon;
grant execute on function public.my_mentions(integer) to authenticated;

-- My friends' usernames, for the @ suggestions while writing a log.
create or replace function public.my_friend_handles()
returns table (username text, display_name text)
language sql stable security definer set search_path = '' as $$
  select p.username, p.display_name
  from public.friendships f
  join public.profiles p
    on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
  order by lower(p.username);
$$;
revoke execute on function public.my_friend_handles() from public, anon;
grant execute on function public.my_friend_handles() to authenticated;
