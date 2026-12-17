-- Milestone 6: the Feed (Strain of the Week, Like You, Suggested) and Joint Points.

-- One row per strain log with everything a card shows. Runs with the reader's own
-- access rules (security_invoker), so it only shows what they could read anyway.
create view public.log_cards with (security_invoker = true) as
select
  l.id as log_id,
  l.user_id,
  p.username,
  p.display_name,
  a.image_path as avatar_path,
  s.id as strain_id,
  s.name as strain_name,
  l.logged_on,
  l.created_at,
  l.type,
  l.brand,
  l.dispensary_name,
  l.dispensary_city,
  l.dispensary_state,
  l.hearts,
  l.notes,
  l.smells,
  coalesce((select array_agg(lt.terpene_id::integer order by lt.terpene_id) from public.log_tags lt
            where lt.log_id = l.id and lt.kind = 'terpene'), '{}') as terpene_ids,
  coalesce((select array_agg(t.name order by t.id) from public.log_tags lt join public.terpenes t on t.id = lt.terpene_id
            where lt.log_id = l.id and lt.kind = 'terpene'), '{}') as terpenes,
  coalesce((select array_agg(e.name order by e.id) from public.log_tags lt join public.effects e on e.id = lt.effect_id
            where lt.log_id = l.id and lt.kind = 'effect'), '{}') as effects,
  coalesce((select array_agg(x.name order by x.id) from public.log_tags lt join public.activities x on x.id = lt.activity_id
            where lt.log_id = l.id and lt.kind = 'activity'), '{}') as activities,
  (select count(*)::integer from public.joint_points jp where jp.log_id = l.id) as joint_points,
  exists (select 1 from public.joint_points jp where jp.log_id = l.id and jp.giver_id = (select auth.uid())) as given_by_me
from public.strain_logs l
join public.profiles p on p.id = l.user_id
join public.strains s on s.id = l.strain_id
left join public.avatars a on a.id = p.avatar_id;
grant select on public.log_cards to authenticated;

-- The signed-in user's Terpene Profile ids, for "matches" and glowing terpenes.
create function public.my_terpene_ids()
returns integer[]
language sql stable set search_path = '' as $$
  select coalesce(array_agg(pt.terpene_id::integer), '{}') from public.profile_terpenes(auth.uid()) pt;
$$;
grant execute on function public.my_terpene_ids() to authenticated;

-- #1 Strain This Week: logged the most times across the platform in the last 7 days
-- (ties go to the most recently logged). Its most-logged terpenes, feelings and activities.
create function public.strain_of_the_week()
returns table (
  strain_id bigint,
  name text,
  users integer,
  logs integer,
  terpenes text[],
  matching_terpenes text[],
  effects text[],
  activities text[],
  notes integer
)
language sql stable set search_path = '' as $$
  with week as (
    select * from public.strain_logs where logged_on >= current_date - 6
  ),
  top as (
    select w.strain_id, count(distinct w.user_id)::integer as users, count(*)::integer as logs
    from week w group by w.strain_id
    order by count(*) desc, count(distinct w.user_id) desc, max(w.created_at) desc
    limit 1
  ),
  tags as (
    select lt.kind, lt.terpene_id, lt.effect_id, lt.activity_id
    from public.log_tags lt join week w on w.id = lt.log_id
    where w.strain_id = (select strain_id from top)
  ),
  mine as (select unnest(public.my_terpene_ids()) as id)
  select
    s.id, s.name, top.users, top.logs,
    coalesce((select array_agg(name) from (select t.name from tags g join public.terpenes t on t.id = g.terpene_id
              group by t.id, t.name order by count(*) desc, t.id limit 5) x), '{}'),
    coalesce((select array_agg(name) from (select t.name from tags g join public.terpenes t on t.id = g.terpene_id
              where t.id in (select id from mine) group by t.id, t.name order by count(*) desc, t.id limit 5) x), '{}'),
    coalesce((select array_agg(name) from (select e.name from tags g join public.effects e on e.id = g.effect_id
              group by e.id, e.name order by count(*) desc, e.id limit 5) x), '{}'),
    coalesce((select array_agg(name) from (select a.name from tags g join public.activities a on a.id = g.activity_id
              group by a.id, a.name order by count(*) desc, a.id limit 5) x), '{}'),
    (select count(*)::integer from public.strain_logs l where l.strain_id = s.id and l.notes is not null)
  from top join public.strains s on s.id = top.strain_id;
$$;
grant execute on function public.strain_of_the_week() to authenticated;

-- The notes everyone has written on a strain (for expanding Strain of the Week).
-- Most Joint Points first, then newest.
create function public.strain_notes(strain bigint, max_results integer default 30)
returns setof public.log_cards
language sql stable set search_path = '' as $$
  select c.* from public.log_cards c
  where c.strain_id = strain and c.notes is not null
  order by c.joint_points desc, c.logged_on desc, c.log_id desc
  limit greatest(1, least(coalesce(max_results, 30), 100));
$$;
grant execute on function public.strain_notes(bigint, integer) to authenticated;


-- Like You: friends' logs from the last 7 days that share at least one terpene
-- with your Terpene Profile, most shared first.
create function public.feed_like_you(max_results integer default 30)
returns table (card public.log_cards, matching_terpenes text[])
language sql stable security definer set search_path = '' as $$
  with mine as (select unnest(public.my_terpene_ids()) as id),
  friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
    from public.friendships f
    where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
  ),
  cards as (
    select c, array(select t.name from public.terpenes t where t.id = any(c.terpene_ids) and t.id in (select id from mine) order by t.id) as m
    from public.log_cards c
    where c.user_id in (select id from friends) and c.logged_on >= current_date - 6
  )
  select c, m from cards
  where cardinality(m) > 0
  order by cardinality(m) desc, (c).logged_on desc, (c).log_id desc
  limit greatest(1, least(coalesce(max_results, 30), 100));
$$;
revoke execute on function public.feed_like_you(integer) from public, anon;
grant execute on function public.feed_like_you(integer) to authenticated;

-- Suggested: logs from people who aren't your friends, last 14 days. Most shared
-- terpenes first, then logs with notes, then newest. Paged for endless scroll.
create function public.feed_suggested(page_offset integer default 0, page_size integer default 20)
returns table (card public.log_cards, matching_terpenes text[])
language sql stable security definer set search_path = '' as $$
  with mine as (select unnest(public.my_terpene_ids()) as id),
  friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
    from public.friendships f
    where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
  ),
  cards as (
    select c, array(select t.name from public.terpenes t where t.id = any(c.terpene_ids) and t.id in (select id from mine) order by t.id) as m
    from public.log_cards c
    where c.user_id <> auth.uid() and c.user_id not in (select id from friends) and c.logged_on >= current_date - 13
  )
  select c, m from cards
  order by cardinality(m) desc, ((c).notes is not null) desc, (c).logged_on desc, (c).log_id desc
  offset greatest(0, coalesce(page_offset, 0))
  limit greatest(1, least(coalesce(page_size, 20), 50));
$$;
revoke execute on function public.feed_suggested(integer, integer) from public, anon;
grant execute on function public.feed_suggested(integer, integer) to authenticated;

-- Joint Points tally for a profile: "A tally of the good vibes you've sent and received".
create function public.joint_point_tally(profile_id uuid)
returns table (sent integer, received integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::integer from public.joint_points jp where jp.giver_id = profile_id),
    (select count(*)::integer from public.joint_points jp join public.strain_logs l on l.id = jp.log_id where l.user_id = profile_id);
$$;
grant execute on function public.joint_point_tally(uuid) to authenticated;

-- My Circle now returns the same cards as the Feed (with Joint Points).
-- Same order as before: most shared terpenes, then notes, then newest.
drop function if exists public.my_circle();
create function public.my_circle()
returns table (card public.log_cards, matching_terpenes text[])
language sql stable security definer set search_path = '' as $$
  with mine as (select unnest(public.my_terpene_ids()) as id),
  friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
    from public.friendships f
    where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
  ),
  cards as (
    select c, array(select t.name from public.terpenes t where t.id = any(c.terpene_ids) and t.id in (select id from mine) order by t.id) as m
    from public.log_cards c
    where c.user_id in (select id from friends) and c.logged_on >= current_date - 14
  )
  select c, m from cards
  order by cardinality(m) desc, ((c).notes is not null) desc, (c).logged_on desc, (c).log_id desc
  limit 100;
$$;
revoke execute on function public.my_circle() from public, anon;
grant execute on function public.my_circle() to authenticated;
