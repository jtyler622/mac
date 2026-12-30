-- "Picked for you" on the Strain Journal (JT, 2026-12-29): strains someone hasn't tried that fit their
-- terpenes, feelings, ratings and how they like to consume. Plain matching rules, no AI.
-- Run after supabase-m18-consumption-methods.sql and supabase-m19-quick-log.sql. Safe to run twice.
--
-- How a strain earns its place (its top 3 terpenes count 1, 0.7 and 0.5):
--   1. Terpenes: each one on their Terpene Profile adds up to 1. Terpenes in strains they rate high add
--      more, and terpenes in strains they rate low take away.
--   2. Feelings: 1 for each feeling they're after that its terpenes are known for, or that 2 or more
--      members felt on it.
--   3. Ratings: a little more when its terpenes line up with a strain they gave 4 or 5 hearts, and when
--      members rate it well; less when members don't like it.
--   4. How they consume: a little more when 3 or more members who consume the same way gave it 4 or 5 hearts.
-- Left out: strains they've logged, starred or put on their list, and strains with too few terpene reports.

-- Bowls, pipes and rolls are all smoking, so they count as one way.
create or replace function public.consumption_family(method text)
returns text
language sql immutable set search_path = '' as $$
  select case
    when method in ('bowl', 'pipe', 'roll', 'smoked', 'smoking') then 'smoke'
    when method in ('dab', 'edible', 'vape') then method
  end;
$$;

-- goals = the feelings to match, the same ones My Terpene Profile uses.
create or replace function public.picked_for_you(goals text[] default '{}', max_results integer default 12)
returns table (
  strain_id bigint,
  name text,
  terpenes jsonb,        -- top 3: name, color, and whether it's one of their own
  feelings text[],       -- which of their feelings it fits
  similar_to text,       -- a strain they rated 4 or 5 with matching terpenes
  method_fans integer    -- members who consume the same way and gave it 4 or 5 hearts; null under 3
)
language sql stable security definer set search_path = '' as $$
  with me as (select auth.uid() as uid),
  goal as (
    select e.id, e.name from public.effects e
    where e.name = any ((coalesce(goals, '{}'))[1:3])
  ),
  -- The usual terpenes of every strain, ranked the same way as My List to Try.
  ranked as (
    select o.strain_id, o.terpene_id,
           row_number() over (partition by o.strain_id order by sum(1.0 / coalesce(o.rank, 6)) desc, o.terpene_id) as place
    from public.terpene_observations o
    group by o.strain_id, o.terpene_id
  ),
  facts as (
    select r.strain_id, r.terpene_id, r.place, (array[1, 0.7, 0.5])[r.place] as weight
    from ranked r where r.place <= 3
  ),
  -- One lab test or one person is a report; a strain needs two.
  known as (
    select o.strain_id
    from public.terpene_observations o
    left join public.strain_logs l on l.id = o.log_id
    group by o.strain_id
    having count(distinct coalesce(l.user_id::text, concat_ws('|', o.source, o.brand, o.state, o.tested_on, o.batch))) >= 2
  ),

  -- What they've rated, one line per strain. A starred favorite counts as 5 hearts.
  rated as (
    select x.strain_id, avg(x.hearts) as hearts
    from (
      select l.strain_id, l.hearts from public.strain_logs l where l.user_id = (select uid from me) and l.hearts is not null
      union all
      select p.strain_id, 5 from public.profile_picks p where p.user_id = (select uid from me) and p.kind = 'favorite_strain'
    ) x
    group by x.strain_id
  ),
  -- The terpenes on their own entries, or the strain's usual ones when the entry has none.
  rated_terpenes as (
    select distinct l.strain_id, t.terpene_id
    from public.strain_logs l join public.log_tags t on t.log_id = l.id and t.kind = 'terpene'
    where l.user_id = (select uid from me)
    union
    select f.strain_id, f.terpene_id from facts f
    where not exists (
      select 1 from public.strain_logs l join public.log_tags t on t.log_id = l.id and t.kind = 'terpene'
      where l.user_id = (select uid from me) and l.strain_id = f.strain_id)
  ),
  liking as (
    select rt.terpene_id, (avg(r.hearts) - 3) * 0.3 as points
    from rated r join rated_terpenes rt on rt.strain_id = r.strain_id
    group by rt.terpene_id
    having count(*) >= 2
  ),
  mine as (
    select pt.terpene_id, 1.15 - 0.15 * pt.rank as points
    from public.profile_terpenes((select uid from me)) pt
    where pt.rank <= 3
  ),

  candidate as (
    select k.strain_id from known k
    where (select uid from me) is not null
      and not exists (select 1 from public.strain_logs l where l.user_id = (select uid from me) and l.strain_id = k.strain_id)
      and not exists (select 1 from public.try_list t where t.user_id = (select uid from me) and t.strain_id = k.strain_id)
      and not exists (select 1 from public.profile_picks p where p.user_id = (select uid from me) and p.kind = 'favorite_strain' and p.strain_id = k.strain_id)
  ),
  terpene_score as (
    select f.strain_id, sum(f.weight * (coalesce(m.points, 0) + coalesce(k.points, 0))) as points
    from candidate c
    join facts f on f.strain_id = c.strain_id
    left join mine m on m.terpene_id = f.terpene_id
    left join liking k on k.terpene_id = f.terpene_id
    group by f.strain_id
  ),
  feeling_hit as (
    select h.strain_id, h.effect_id, max(h.points) as points
    from (
      select f.strain_id, g.id as effect_id, f.weight as points
      from facts f
      join public.terpene_effects te on te.terpene_id = f.terpene_id
      join goal g on g.id = te.effect_id
      union all
      select l.strain_id, g.id, 1
      from goal g
      join public.log_tags t on t.effect_id = g.id and t.kind = 'effect'
      join public.strain_logs l on l.id = t.log_id
      join public.profiles p on p.id = l.user_id and not p.is_demo
      group by l.strain_id, g.id
      having count(distinct l.user_id) >= 2
    ) h
    group by h.strain_id, h.effect_id
  ),
  feeling_score as (
    select h.strain_id, sum(h.points) as points, array_agg(g.name order by array_position(goals, g.name)) as names
    from feeling_hit h join goal g on g.id = h.effect_id
    group by h.strain_id
  ),
  -- A strain they love counts as similar when it has the same top terpene and shares two of the top three.
  similar_strain as (
    select distinct on (a.strain_id) a.strain_id, s.name
    from rated r
    join facts b on b.strain_id = r.strain_id
    join facts a on a.terpene_id = b.terpene_id and a.strain_id <> b.strain_id
    join public.strains s on s.id = r.strain_id
    where r.hearts >= 4
    group by a.strain_id, r.strain_id, r.hearts, s.name
    having count(*) >= 2 and bool_or(a.place = 1 and b.place = 1)
    order by a.strain_id, count(*) desc, r.hearts desc, s.name
  ),

  my_ways as (
    select public.consumption_family(m) as way
    from public.user_preferences u, unnest(u.consumption_methods) m
    where u.user_id = (select uid from me)
    union
    select public.consumption_family(c.method) from public.check_ins c where c.user_id = (select uid from me)
  ),
  -- Other members' ratings, only ever used as totals. How someone consumed that entry comes first,
  -- then the ways they picked for their profile.
  member_rating as (
    select l.strain_id, l.user_id, avg(l.hearts) as hearts,
      bool_or(case
        when c.log_id is not null then public.consumption_family(c.method) in (select w.way from my_ways w)
        else exists (
          select 1 from public.user_preferences u, unnest(u.consumption_methods) m
          where u.user_id = l.user_id and public.consumption_family(m) in (select w.way from my_ways w))
      end) as same_way
    from public.strain_logs l
    join public.profiles p on p.id = l.user_id and not p.is_demo
    left join public.check_ins c on c.log_id = l.id
    where l.hearts is not null and l.user_id <> (select uid from me)
    group by l.strain_id, l.user_id
  ),
  members as (
    select r.strain_id, count(*) as raters, avg(r.hearts) as hearts,
      count(*) filter (where r.same_way and r.hearts >= 4) as fans
    from member_rating r group by r.strain_id
  ),

  scored as (
    select s.id, s.name, s.popularity, fs.names, ss.name as similar_to,
      case when mb.fans >= 3 then mb.fans::integer end as fans,
      coalesce(ts.points, 0) + coalesce(fs.points, 0)
        + case when ss.name is not null then 0.3 else 0 end
        + case when mb.raters < 2 or mb.raters is null then 0 when mb.hearts >= 4 then 0.3 when mb.hearts < 3 then -0.5 else 0 end
        + case when mb.fans >= 3 then 0.4 else 0 end as points,
      exists (select 1 from facts f join mine m on m.terpene_id = f.terpene_id where f.strain_id = s.id) as shares,
      (select string_agg(f.terpene_id::text, ',' order by f.terpene_id) from facts f where f.strain_id = s.id) as mix
    from candidate c
    join public.strains s on s.id = c.strain_id
    left join terpene_score ts on ts.strain_id = s.id
    left join feeling_score fs on fs.strain_id = s.id
    left join similar_strain ss on ss.strain_id = s.id
    left join members mb on mb.strain_id = s.id
  ),
  -- At most two strains with the same three terpenes, so the row isn't one strain over and over.
  varied as (
    select x.*, row_number() over (partition by x.mix order by x.points desc, x.popularity desc, x.name) as nth
    from scored x
    where x.points > 0 and (x.shares or x.names is not null or x.similar_to is not null)
  )
  select v.id, v.name,
    (select jsonb_agg(jsonb_build_object('name', t.name, 'color', t.color,
              'mine', exists (select 1 from mine m where m.terpene_id = t.id)) order by f.place)
     from facts f join public.terpenes t on t.id = f.terpene_id where f.strain_id = v.id),
    coalesce(v.names, '{}'), v.similar_to, v.fans
  from varied v
  where v.nth <= 2
  order by v.points desc, v.popularity desc, v.name
  limit greatest(1, least(coalesce(max_results, 12), 24));
$$;
revoke execute on function public.consumption_family(text), public.picked_for_you(text[], integer) from public, anon, authenticated;
grant execute on function public.picked_for_you(text[], integer) to authenticated;

-- Fix: "add to List To Try" stopped working when supabase-m10-sesh-schedule.sql closed are_friends() to members,
-- because the list's access rule calls it. This rule asks only about the person's own friends instead.
create or replace function public.is_my_friend(them uuid)
returns boolean
language sql stable security definer set search_path = '' as $$
  select public.are_friends(auth.uid(), them);
$$;
revoke execute on function public.is_my_friend(uuid) from public, anon, authenticated;
grant execute on function public.is_my_friend(uuid) to authenticated;

drop policy if exists "Users manage their own List To Try" on public.try_list;
create policy "Users manage their own List To Try" on public.try_list
  for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id and (recommended_by is null or public.is_my_friend(recommended_by)));

notify pgrst, 'reload schema';
