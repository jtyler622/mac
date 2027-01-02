-- Profile setup for every member (JT, 2026-12-30). Safe to run twice.
--   * Remembers where someone left off, and which questions they answered "Unsure Yet".
--   * "Picked for you" also counts the activities they like.
-- Topics need nothing new: picking one follows it in Posts, which Dougy already matches on.

-- The same table as in supabase-m18-consumption-methods.sql, in case that one hasn't run yet.
create table if not exists public.user_preferences (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  consumption_methods text[] not null default '{}',
  updated_at timestamptz not null default now(),
  constraint user_preferences_methods_check check (
    consumption_methods <@ array['bowl', 'pipe', 'roll', 'dab', 'edible', 'vape', 'unsure']::text[]
    and cardinality(consumption_methods) <= 7
  )
);
alter table public.user_preferences enable row level security;
drop policy if exists "Users manage their own preferences" on public.user_preferences;
create policy "Users manage their own preferences" on public.user_preferences
  for all to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.user_preferences from anon, authenticated;
grant select, insert, update, delete on public.user_preferences to authenticated;

alter table public.user_preferences
  add column if not exists setup_draft jsonb,
  add column if not exists unsure text[] not null default '{}';
alter table public.user_preferences drop constraint if exists user_preferences_draft_check;
alter table public.user_preferences add constraint user_preferences_draft_check
  check (setup_draft is null or octet_length(setup_draft::text) <= 8000);
alter table public.user_preferences drop constraint if exists user_preferences_unsure_check;
alter table public.user_preferences add constraint user_preferences_unsure_check
  check (unsure <@ array['method', 'effects', 'activities', 'topics', 'strains', 'terpenes', 'avatar']::text[] and cardinality(unsure) <= 7);

-- "Picked for you", the same as in supabase-m22-picked-for-you.sql plus activity_score.
-- Skipped when that file hasn't run yet: run it, then run this one again.
do $do$
begin
  if to_regprocedure('public.picked_for_you(text[], integer)') is null then
    raise notice 'Picked for you is not set up yet, so it was left alone.';
    return;
  end if;
  execute $fn$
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
  -- What they like to do while they sesh, through the feelings that suit each activity, or when 2 or more
  -- members logged the strain for it. A nudge of up to 0.6, never enough to pick a strain by itself.
  activity_score as (
    select h.strain_id, least(0.6, sum(h.points)) as points
    from (
      select x.strain_id, x.activity_id, max(x.points) as points
      from (
        select f.strain_id, k.activity_id, 0.2 * f.weight as points
        from facts f
        join public.terpene_effects te on te.terpene_id = f.terpene_id
        join public.effect_activities ea on ea.effect_id = te.effect_id
        join public.profile_picks k on k.activity_id = ea.activity_id and k.kind = 'activity' and k.user_id = (select uid from me)
        union all
        select l.strain_id, k.activity_id, 0.2
        from public.profile_picks k
        join public.log_tags t on t.activity_id = k.activity_id and t.kind = 'activity'
        join public.strain_logs l on l.id = t.log_id
        join public.profiles p on p.id = l.user_id and not p.is_demo
        where k.kind = 'activity' and k.user_id = (select uid from me)
        group by l.strain_id, k.activity_id
        having count(distinct l.user_id) >= 2
      ) x
      group by x.strain_id, x.activity_id
    ) h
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
        + coalesce(acs.points, 0)
        + case when ss.name is not null then 0.3 else 0 end
        + case when mb.raters < 2 or mb.raters is null then 0 when mb.hearts >= 4 then 0.3 when mb.hearts < 3 then -0.5 else 0 end
        + case when mb.fans >= 3 then 0.4 else 0 end as points,
      exists (select 1 from facts f join mine m on m.terpene_id = f.terpene_id where f.strain_id = s.id) as shares,
      (select string_agg(f.terpene_id::text, ',' order by f.terpene_id) from facts f where f.strain_id = s.id) as mix
    from candidate c
    join public.strains s on s.id = c.strain_id
    left join terpene_score ts on ts.strain_id = s.id
    left join feeling_score fs on fs.strain_id = s.id
    left join activity_score acs on acs.strain_id = s.id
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
$$
  $fn$;
end;
$do$;

-- The site's data service needs to hear about the new columns.
notify pgrst, 'reload schema';
