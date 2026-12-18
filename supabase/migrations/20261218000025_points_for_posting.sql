-- Every log you post earns you 1 Joint Point (JT, 2026-12-18), on top of the 👍 others give you.
-- Counted from your logs, so deleting a log takes its point back.

create or replace function public.my_points()
returns table (earned integer, spent integer, balance integer)
language sql stable security definer set search_path = '' as $$
  with e as (
    select
      (select count(*)::integer from public.joint_points jp
         join public.strain_logs l on l.id = jp.log_id
        where l.user_id = auth.uid() and jp.giver_id <> auth.uid())
      + (select count(*)::integer from public.strain_logs l where l.user_id = auth.uid()) as n
  ),
  s as (select coalesce(sum(price), 0)::integer as n from public.point_purchases where user_id = auth.uid())
  select e.n, s.n, e.n - s.n from e, s;
$$;
revoke execute on function public.my_points() from public, anon;
grant execute on function public.my_points() to authenticated;

-- The profile's "Joint Points earned" box: 👍 received plus 1 per log posted.
create or replace function public.joint_point_tally(profile_id uuid)
returns table (sent integer, received integer)
language sql stable security definer set search_path = '' as $$
  select
    (select count(*)::integer from public.joint_points jp where jp.giver_id = profile_id),
    (select count(*)::integer from public.joint_points jp join public.strain_logs l on l.id = jp.log_id
      where l.user_id = profile_id)
    + (select count(*)::integer from public.strain_logs l where l.user_id = profile_id);
$$;
grant execute on function public.joint_point_tally(uuid) to authenticated;
