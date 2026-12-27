-- Joints given on live sesh comments before the feature went live don't earn points (JT, 2026-12-27).
-- It went live when PR 87 was merged: 2026-12-27 05:52:39 UTC. Duck points still count, everywhere.
-- Run after 20261227000080_comment_points.sql. Safe to run twice.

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
  )::integer;
$$;
revoke execute on function public.points_earned(uuid) from public, anon, authenticated;
