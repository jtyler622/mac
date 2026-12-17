-- Milestone 5: Friends. Online status, friend requests, My Circle and Suggested Friends.

-- Online status --------------------------------------------------------------------
-- Each signed-in page checks in every couple of minutes. Seen in the last 5 minutes = online.
-- Only you and your friends can see when you were last here.
create table public.user_presence (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  last_seen_at timestamptz not null default now()
);
alter table public.user_presence enable row level security;
create policy "Users and their friends see presence" on public.user_presence
  for select to authenticated
  using (
    user_id = (select auth.uid())
    or exists (
      select 1 from public.friendships f
      where f.status = 'accepted'
        and ((f.requester_id = (select auth.uid()) and f.addressee_id = user_id)
          or (f.addressee_id = (select auth.uid()) and f.requester_id = user_id))
    )
  );

create function public.touch_presence()
returns void
language sql security definer set search_path = '' as $$
  insert into public.user_presence (user_id, last_seen_at)
  select auth.uid(), now() where auth.uid() is not null
  on conflict (user_id) do update set last_seen_at = now();
$$;
revoke execute on function public.touch_presence() from public, anon;
grant execute on function public.touch_presence() to authenticated;

-- Friend requests ------------------------------------------------------------------
-- Send a request by username. If they already asked you, this accepts theirs instead.
-- Returns 'sent', 'accepted', 'already_friends', 'already_sent' or 'not_found'.
create function public.send_friend_request(target_username text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  them uuid;
  existing public.friendships;
begin
  if me is null then raise exception 'Not signed in'; end if;
  select p.id into them from public.profiles p where lower(p.username) = lower(btrim(target_username));
  if them is null or them = me then return 'not_found'; end if;

  select * into existing from public.friendships f
  where (f.requester_id = me and f.addressee_id = them) or (f.requester_id = them and f.addressee_id = me);

  if existing.requester_id is null then
    insert into public.friendships (requester_id, addressee_id) values (me, them);
    return 'sent';
  elsif existing.status = 'accepted' then
    return 'already_friends';
  elsif existing.requester_id = me then
    return 'already_sent';
  else
    update public.friendships set status = 'accepted', accepted_at = now()
    where requester_id = them and addressee_id = me;
    return 'accepted';
  end if;
end;
$$;
revoke execute on function public.send_friend_request(text) from public, anon;
grant execute on function public.send_friend_request(text) to authenticated;

-- Accepting must set accepted_at; keep it honest whichever way the row is updated.
create function public.stamp_friendship_accepted()
returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'accepted' and old.status <> 'accepted' then
    new.accepted_at := now();
  end if;
  if new.requester_id <> old.requester_id or new.addressee_id <> old.addressee_id then
    raise exception 'Friendships cannot change who they are between';
  end if;
  return new;
end;
$$;
create trigger friendships_stamp_accepted before update on public.friendships
  for each row execute function public.stamp_friendship_accepted();

-- The popup's list: friends (online first), requests to you, and requests you sent.
create function public.my_friends()
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_path text,
  relation text,          -- 'friend', 'incoming' or 'outgoing'
  online boolean,
  last_seen_at timestamptz
)
language sql stable security definer set search_path = '' as $$
  select
    p.id, p.username, p.display_name, a.image_path,
    case when f.status = 'accepted' then 'friend'
         when f.addressee_id = auth.uid() then 'incoming'
         else 'outgoing' end,
    f.status = 'accepted' and coalesce(pr.last_seen_at > now() - interval '5 minutes', false),
    case when f.status = 'accepted' then pr.last_seen_at end
  from public.friendships f
  join public.profiles p on p.id = case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end
  left join public.avatars a on a.id = p.avatar_id
  left join public.user_presence pr on pr.user_id = p.id
  where auth.uid() in (f.requester_id, f.addressee_id)
  order by (f.status = 'accepted') desc,
    (f.status = 'accepted' and coalesce(pr.last_seen_at > now() - interval '5 minutes', false)) desc,
    pr.last_seen_at desc nulls last, lower(p.display_name);
$$;
revoke execute on function public.my_friends() from public, anon;
grant execute on function public.my_friends() to authenticated;

-- My Circle ------------------------------------------------------------------------
-- Friends' logs from the last 2 weeks. Closest to your Terpene Profile first
-- (most shared terpenes), then logs with notes, then newest.
create function public.my_circle()
returns table (
  log_id bigint,
  user_id uuid,
  username text,
  display_name text,
  avatar_path text,
  strain_id bigint,
  strain_name text,
  logged_on date,
  type public.strain_type,
  brand text,
  dispensary_name text,
  dispensary_city text,
  dispensary_state text,
  hearts smallint,
  notes text,
  smells text[],
  terpenes text[],
  matching_terpenes text[],
  effects text[],
  activities text[]
)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id),
  my_terps as (select pt.terpene_id from me, public.profile_terpenes(me.id) pt),
  friends as (
    select case when f.requester_id = me.id then f.addressee_id else f.requester_id end as id
    from public.friendships f, me
    where f.status = 'accepted' and me.id in (f.requester_id, f.addressee_id)
  ),
  logs as (
    select l.*,
      coalesce((select array_agg(t.name order by t.id) from public.log_tags lt join public.terpenes t on t.id = lt.terpene_id
                where lt.log_id = l.id and lt.kind = 'terpene'), '{}') as terps,
      coalesce((select array_agg(t.name order by t.id) from public.log_tags lt join public.terpenes t on t.id = lt.terpene_id
                where lt.log_id = l.id and lt.kind = 'terpene' and lt.terpene_id in (select terpene_id from my_terps)), '{}') as matches
    from public.strain_logs l
    where l.user_id in (select id from friends) and l.logged_on >= current_date - 14
  )
  select
    l.id, p.id, p.username, p.display_name, a.image_path, s.id, s.name, l.logged_on, l.type, l.brand,
    l.dispensary_name, l.dispensary_city, l.dispensary_state, l.hearts, l.notes, l.smells, l.terps, l.matches,
    coalesce((select array_agg(e.name order by e.id) from public.log_tags lt join public.effects e on e.id = lt.effect_id
              where lt.log_id = l.id and lt.kind = 'effect'), '{}'),
    coalesce((select array_agg(x.name order by x.id) from public.log_tags lt join public.activities x on x.id = lt.activity_id
              where lt.log_id = l.id and lt.kind = 'activity'), '{}')
  from logs l
  join public.profiles p on p.id = l.user_id
  join public.strains s on s.id = l.strain_id
  left join public.avatars a on a.id = p.avatar_id
  order by cardinality(l.matches) desc, (l.notes is not null) desc, l.logged_on desc, l.id desc
  limit 100;
$$;
revoke execute on function public.my_circle() from public, anon;
grant execute on function public.my_circle() to authenticated;

-- Suggested Friends ----------------------------------------------------------------
-- 1. Friends of your friends whose recent logs share your terpenes.
-- 2. Friends of your friends who wrote notes recently.
-- 3. Other people whose recent logs share your terpenes (same state first).
-- Never yourself, or anyone you're already friends with or have a request with.
create function public.suggested_friends(max_results integer default 12)
returns table (
  user_id uuid,
  username text,
  display_name text,
  avatar_path text,
  mutual_friend text,      -- the display name of one friend you share, if any
  mutual_count integer,
  shared_terpenes text[],
  reason text              -- 'friend_of_friend', 'friend_of_friend_notes' or 'similar_terpenes'
)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as id, (select state from public.profiles where id = auth.uid()) as state),
  my_terps as (select pt.terpene_id from me, public.profile_terpenes(me.id) pt),
  my_friends as (
    select case when f.requester_id = me.id then f.addressee_id else f.requester_id end as id
    from public.friendships f, me
    where f.status = 'accepted' and me.id in (f.requester_id, f.addressee_id)
  ),
  taken as (
    select case when f.requester_id = me.id then f.addressee_id else f.requester_id end as id
    from public.friendships f, me where me.id in (f.requester_id, f.addressee_id)
    union select id from me
  ),
  fof as (
    select case when f.requester_id = mf.id then f.addressee_id else f.requester_id end as id,
           count(*)::integer as mutual_count, min(mf.id::text)::uuid as via
    from public.friendships f
    join my_friends mf on mf.id in (f.requester_id, f.addressee_id)
    where f.status = 'accepted'
    group by 1
  ),
  recent as (
    select l.user_id,
      array_agg(distinct t.name) filter (where lt.terpene_id in (select terpene_id from my_terps)) as shared,
      bool_or(l.notes is not null) as has_notes
    from public.strain_logs l
    left join public.log_tags lt on lt.log_id = l.id and lt.kind = 'terpene'
    left join public.terpenes t on t.id = lt.terpene_id
    where l.logged_on >= current_date - 14
    group by l.user_id
  ),
  candidates as (
    select p.id, fof.mutual_count, fof.via, coalesce(r.shared, '{}') as shared, coalesce(r.has_notes, false) as has_notes,
      case
        when fof.id is not null and cardinality(coalesce(r.shared, '{}')) > 0 then 1
        when fof.id is not null and coalesce(r.has_notes, false) then 2
        when fof.id is null and cardinality(coalesce(r.shared, '{}')) > 0 then 3
        when fof.id is not null then 4
        else null
      end as tier,
      (p.state is not null and p.state = (select state from me)) as same_state
    from public.profiles p
    left join fof on fof.id = p.id
    left join recent r on r.user_id = p.id
    where p.id not in (select id from taken)
  )
  select c.id, p.username, p.display_name, a.image_path, v.display_name, coalesce(c.mutual_count, 0), c.shared,
    case c.tier when 1 then 'friend_of_friend' when 2 then 'friend_of_friend_notes' when 4 then 'friend_of_friend' else 'similar_terpenes' end
  from candidates c
  join public.profiles p on p.id = c.id
  left join public.avatars a on a.id = p.avatar_id
  left join public.profiles v on v.id = c.via
  where c.tier is not null
  order by c.tier, cardinality(c.shared) desc, coalesce(c.mutual_count, 0) desc, c.same_state desc, lower(p.display_name)
  limit greatest(1, least(coalesce(max_results, 12), 50));
$$;
revoke execute on function public.suggested_friends(integer) from public, anon;
grant execute on function public.suggested_friends(integer) to authenticated;

-- Friendship status with one person (for their profile page).
create function public.friendship_with(other_id uuid)
returns text
language sql stable security definer set search_path = '' as $$
  select case
    when other_id = auth.uid() then 'self'
    when f.status = 'accepted' then 'friend'
    when f.addressee_id = auth.uid() then 'incoming'
    when f.requester_id = auth.uid() then 'outgoing'
    else 'none' end
  from (select 1) x
  left join public.friendships f
    on (f.requester_id = auth.uid() and f.addressee_id = other_id) or (f.addressee_id = auth.uid() and f.requester_id = other_id);
$$;
revoke execute on function public.friendship_with(uuid) from public, anon;
grant execute on function public.friendship_with(uuid) to authenticated;
