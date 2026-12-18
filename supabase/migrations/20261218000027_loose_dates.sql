-- Loose dates on strain entries (JT, 2026-12-18): "March 2024" or "summer '97"
-- instead of an exact day. logged_on keeps a rough date for sorting (the first
-- day of that month, season or year); logged_when keeps the words to show.
alter table public.strain_logs
  add column if not exists logged_when text check (logged_when is null or char_length(logged_when) between 1 and 30);

-- Same view as before with logged_when added at the end; nothing else changes.
create or replace view public.log_cards with (security_invoker = true) as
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
  exists (select 1 from public.joint_points jp where jp.log_id = l.id and jp.giver_id = (select auth.uid())) as given_by_me,
  coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'color', t.color, 'percent', lt.percent)
                             order by lt.percent desc nulls last, lt.id)
            from public.log_tags lt join public.terpenes t on t.id = lt.terpene_id
            where lt.log_id = l.id and lt.kind = 'terpene'), '[]'::jsonb) as terpene_details,
  l.logged_when
from public.strain_logs l
join public.profiles p on p.id = l.user_id
join public.strains s on s.id = l.strain_id
left join public.avatars a on a.id = p.avatar_id;
grant select on public.log_cards to authenticated;
