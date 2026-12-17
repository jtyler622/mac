-- Points Place (JT 2026-12-17; name is a placeholder): spend the Joint Points you've
-- earned on avatars and buddies. Cloud types and borders are Phase 2 teasers.
-- Balance = Joint Points received on your logs - points spent. Points can't be bought.

alter table public.avatars add column if not exists price integer not null default 0 check (price >= 0);
alter table public.buddies add column if not exists price integer not null default 0 check (price >= 0);

create table if not exists public.shop_items (
  id smallint generated always as identity primary key,
  kind text not null check (kind in ('avatar', 'buddy', 'cloud', 'border', 'other')),
  name text not null,
  blurb text not null default '',
  image_path text,
  price integer not null check (price >= 0),
  avatar_id smallint references public.avatars (id) on delete cascade,
  buddy_id smallint references public.buddies (id) on delete cascade,
  available boolean not null default true,   -- false = shown as "coming soon"
  phase text,                                -- e.g. 'Phase 2'
  sort integer not null default 0,
  unique (kind, name)
);
alter table public.shop_items enable row level security;
drop policy if exists "Signed-in users can see the shop" on public.shop_items;
create policy "Signed-in users can see the shop" on public.shop_items for select to authenticated using (true);
grant select on public.shop_items to authenticated;

create table if not exists public.point_purchases (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  item_id smallint not null references public.shop_items (id) on delete restrict,
  price integer not null,
  bought_at timestamptz not null default now(),
  unique (user_id, item_id)
);
alter table public.point_purchases enable row level security;
drop policy if exists "Users see their own purchases" on public.point_purchases;
create policy "Users see their own purchases" on public.point_purchases for select to authenticated
  using ((select auth.uid()) = user_id);
grant select on public.point_purchases to authenticated;
-- No insert/update/delete grants: buying only happens through buy_shop_item().

create or replace function public.my_points()
returns table (earned integer, spent integer, balance integer)
language sql stable security definer set search_path = '' as $$
  with e as (
    select count(*)::integer as n from public.joint_points jp
    join public.strain_logs l on l.id = jp.log_id
    where l.user_id = auth.uid() and jp.giver_id <> auth.uid()
  ),
  s as (select coalesce(sum(price), 0)::integer as n from public.point_purchases where user_id = auth.uid())
  select e.n, s.n, e.n - s.n from e, s;
$$;
revoke execute on function public.my_points() from public, anon;
grant execute on function public.my_points() to authenticated;

-- Returns 'bought', 'owned', 'short' (not enough points) or 'unavailable'.
create or replace function public.buy_shop_item(item smallint)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  it public.shop_items;
  bal integer;
begin
  if uid is null then raise exception 'Not signed in'; end if;
  -- One purchase at a time per person, so the balance check can't be raced.
  perform pg_advisory_xact_lock(hashtextextended(uid::text, 42));
  select * into it from public.shop_items where id = item;
  if not found or not it.available then return 'unavailable'; end if;
  if exists (select 1 from public.point_purchases where user_id = uid and item_id = item) then return 'owned'; end if;
  select balance into bal from public.my_points();
  if bal < it.price then return 'short'; end if;
  insert into public.point_purchases (user_id, item_id, price) values (uid, item, it.price);
  return 'bought';
end;
$$;
revoke execute on function public.buy_shop_item(smallint) from public, anon;
grant execute on function public.buy_shop_item(smallint) to authenticated;

-- Avatars and buddies with a price must be bought before they can be used.
create or replace function public.owns_look(uid uuid, avatar smallint, buddy smallint)
returns boolean
language sql stable security definer set search_path = '' as $$
  select
    (avatar is null or coalesce((select price from public.avatars where id = avatar), 0) = 0
      or exists (select 1 from public.point_purchases pp join public.shop_items si on si.id = pp.item_id
                 where pp.user_id = uid and si.avatar_id = avatar))
    and
    (buddy is null or coalesce((select price from public.buddies where id = buddy), 0) = 0
      or exists (select 1 from public.point_purchases pp join public.shop_items si on si.id = pp.item_id
                 where pp.user_id = uid and si.buddy_id = buddy));
$$;
grant execute on function public.owns_look(uuid, smallint, smallint) to authenticated;

-- security invoker so current_user is the signed-in role (the SQL editor and
-- admin tools can still set any look).
create or replace function public.guard_profile_look() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if (new.avatar_id is distinct from old.avatar_id or new.buddy_id is distinct from old.buddy_id)
     and current_user in ('anon', 'authenticated')
     and not public.owns_look(new.id,
           case when new.avatar_id is distinct from old.avatar_id then new.avatar_id end,
           case when new.buddy_id is distinct from old.buddy_id then new.buddy_id end) then
    raise exception 'Get that look in Points Place first';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_look on public.profiles;
create trigger profiles_guard_look before update on public.profiles
  for each row execute function public.guard_profile_look();
