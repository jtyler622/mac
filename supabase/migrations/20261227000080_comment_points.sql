-- Joints on live sesh comments earn the writer 1 Joint Point each (JT, 2026-12-27).
-- One per person per comment, and none on your own (toggle_comment_like already makes sure of both).
-- Counted from the likes, so taking one back takes the point back. Comments liked before this count too.
-- Run after supabase-m9-post-points-and-wait.sql. Safe to run twice.

do $$ begin
  if to_regclass('public.post_settings') is null then
    raise exception 'Run supabase-m9-post-points-and-wait.sql first, then run this file again.';
  end if;
end $$;

create index if not exists room_comments_user_idx on public.room_comments (user_id);

-- Everything someone has ever earned. The one place to add a new way to earn.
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
        where c.user_id = profile_id and k.user_id <> profile_id)
    + (select coalesce(sum(d.points), 0) from public.room_duck_catches d where d.user_id = profile_id)
    + (select coalesce(sum(x.bonus), 0) from public.room_extensions x where x.user_id = profile_id)
  )::integer;
$$;
revoke execute on function public.points_earned(uuid) from public, anon, authenticated;

create or replace function public.my_points()
returns table (earned integer, spent integer, balance integer)
language sql stable security definer set search_path = '' as $$
  with e as (select public.points_earned(auth.uid()) as n),
  s as (
    select (select coalesce(sum(price), 0) from public.point_purchases where user_id = auth.uid())
         + (select coalesce(sum(price), 0) from public.room_extensions where user_id = auth.uid()) as n
  )
  select e.n, s.n::integer, (e.n - s.n)::integer from e, s;
$$;
revoke execute on function public.my_points() from public, anon;
grant execute on function public.my_points() to authenticated;

-- The profile's count. "received" is now the same number Points Place shows as earned.
create or replace function public.joint_point_tally(profile_id uuid)
returns table (sent integer, received integer)
language sql stable security definer set search_path = '' as $$
  select
    ((select count(*) from public.joint_points jp where jp.giver_id = profile_id)
     + (select count(*) from public.post_votes v where v.user_id = profile_id and v.vote = 1)
     + (select count(*) from public.room_comment_likes k where k.user_id = profile_id))::integer,
    public.points_earned(profile_id);
$$;
revoke execute on function public.joint_point_tally(uuid) from public, anon;
grant execute on function public.joint_point_tally(uuid) to authenticated;
