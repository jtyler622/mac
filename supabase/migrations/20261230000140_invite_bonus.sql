-- "Invite 3 friends" (JT, 2026-12-30): when the third friend joins with your link you get 80 Joint Points, once,
-- on top of the 42 for each friend. A friend counts when the 42 does: once their account is confirmed.
-- Run after 20261230000120_invite_links.sql (supabase-m10-invite-links.sql holds both). Safe to run twice.
-- Changing it later (Table Editor -> invite_settings): bonus_points = the bonus (0 turns it off), bonus_friends = how many friends.

alter table public.invite_settings add column if not exists bonus_points integer not null default 80 check (bonus_points between 0 and 1000);
alter table public.invite_settings add column if not exists bonus_friends integer not null default 3 check (bonus_friends between 1 and 10);

-- One row per person, so the bonus can only be paid once.
create table if not exists public.invite_bonuses (
  inviter_id uuid primary key references public.profiles (id) on delete cascade,
  points integer not null,
  earned_at timestamptz not null default now()
);
alter table public.invite_bonuses enable row level security;
revoke all on public.invite_bonuses from anon, authenticated;

-- Pays the bonus if this person has enough friends and hasn't had it. Returns the points paid just now (0 if none).
create or replace function public.pay_invite_bonus(inviter uuid)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  s public.invite_settings;
  paid integer;
begin
  -- Two friends joining at the same moment take turns, so neither misses the other in the count.
  perform 1 from public.invite_links l where l.user_id = inviter for update;
  select * into s from public.invite_settings;
  if s.bonus_points = 0 or (select count(*) from public.invite_signups i where i.inviter_id = inviter and i.joined_at is not null) < s.bonus_friends then
    return 0;
  end if;
  insert into public.invite_bonuses (inviter_id, points) values (inviter, s.bonus_points)
  on conflict (inviter_id) do nothing returning points into paid;
  return coalesce(paid, 0);
end $$;
revoke execute on function public.pay_invite_bonus(uuid) from public, anon, authenticated;

-- Same as before, plus the bonus.
create or replace function public.settle_invite(new_user uuid)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  i public.invite_signups;
  who text;
  bonus integer;
begin
  update public.invite_signups set joined_at = now() where new_user_id = new_user and joined_at is null returning * into i;
  if i.id is null then return; end if;
  bonus := public.pay_invite_bonus(i.inviter_id);
  -- The extras never get in the way of someone confirming their email.
  begin
    insert into public.friendships (requester_id, addressee_id) values (new_user, i.inviter_id) on conflict do nothing;
    select p.display_name into who from public.profiles p where p.id = new_user;
    insert into public.user_notices (user_id, kind, title, body, link_label, link_href)
    values (i.inviter_id, 'invite_joined', who || ' joined with your invite!',
      'You earned ' || i.points || ' Joint Points'
        || case when bonus > 0 then ', plus a bonus of ' || bonus || ' for filling your invite tracker' else '' end
        || '. Their friend request is in the friends list, bottom right.', null, null);
  exception when others then
    raise warning 'settle_invite extras failed: %', sqlerrm;
  end;
end $$;
revoke execute on function public.settle_invite(uuid) from public, anon, authenticated;

-- Your own link, and how far along the tracker is. Once the bonus is earned, bonus_points is what was paid.
drop function if exists public.my_invite();
create function public.my_invite()
returns table (code text, real_name text, joined integer, points integer, bonus_points integer, bonus_friends integer, bonus_earned boolean)
language sql stable security definer set search_path = '' as $$
  select l.code, coalesce(l.real_name, p.display_name),
         (select count(*) from public.invite_signups i where i.inviter_id = p.id and i.joined_at is not null)::integer,
         s.points, coalesce(b.points, s.bonus_points), s.bonus_friends, b.inviter_id is not null
  from public.profiles p
  cross join public.invite_settings s
  left join public.invite_links l on l.user_id = p.id
  left join public.invite_bonuses b on b.inviter_id = p.id
  where p.id = auth.uid();
$$;
revoke execute on function public.my_invite() from public, anon;
grant execute on function public.my_invite() to authenticated;

-- Same as before (the one place that counts earned points), plus the bonus.
create or replace function public.points_earned(profile_id uuid)
returns integer
language sql stable security definer set search_path = '' as $$
  select (
    (select count(*) from public.strain_logs l where l.user_id = profile_id)
    + (select count(*) from public.joint_points jp join public.strain_logs l on l.id = jp.log_id
        where l.user_id = profile_id and jp.giver_id <> profile_id)
    + (select count(*) from public.post_votes v join public.posts p on p.id = v.post_id
        where p.user_id = profile_id and v.user_id <> profile_id and v.vote = 1)
    + (select count(*) from public.room_comment_likes k join public.room_comments c on c.id = k.comment_id
        where c.user_id = profile_id and k.user_id <> profile_id
          and k.created_at >= timestamptz '2026-12-27 05:52:39+00')
    + (select coalesce(sum(d.points), 0) from public.room_duck_catches d where d.user_id = profile_id)
    + (select coalesce(sum(x.bonus), 0) from public.room_extensions x where x.user_id = profile_id)
    + (select coalesce(sum(i.points), 0) from public.invite_signups i where i.inviter_id = profile_id and i.joined_at is not null)
    + (select coalesce(sum(b.points), 0) from public.invite_bonuses b where b.inviter_id = profile_id)
  )::integer;
$$;
revoke execute on function public.points_earned(uuid) from public, anon, authenticated;

-- Anyone who already had enough friends join before this ran.
select public.pay_invite_bonus(l.user_id) from public.invite_links l;

notify pgrst, 'reload schema';
