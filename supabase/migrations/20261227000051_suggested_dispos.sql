-- My List to Try: a "suggested dispo" for each strain (JT, 2026-12-26).
-- Safe to run more than once.
-- For each strain, the licensed shops where someone else logged it in the last 60 days,
-- with that person's latest entry. Only shops from official state lists count, never
-- names people typed in. The browser picks the nearest shop, so a person's location is
-- never sent to us.
create or replace function public.strain_shops(strain_ids bigint[])
returns table (
  strain_id bigint, log_id bigint, username text, logged_on date,
  shop text, city text, state text, lat double precision, lng double precision
)
language sql stable security definer set search_path = '' as $$
  select x.strain_id, x.log_id, x.username::text, x.logged_on, x.name, x.city, x.state, x.lat, x.lng
  from (
    select distinct on (l.strain_id, d.id)
           l.strain_id, l.id as log_id, p.username, l.logged_on, d.name, d.city, d.state, d.lat, d.lng
    from public.strain_logs l
    join public.dispensaries d on d.id = l.dispensary_id
    join public.profiles p on p.id = l.user_id
    where auth.uid() is not null
      and l.strain_id = any (coalesce(strain_ids, '{}'))
      and l.user_id <> auth.uid()
      and not p.is_demo
      and l.logged_on between current_date - 60 and current_date + 1
      and d.source_id is not null and d.lat is not null and d.lng is not null
    order by l.strain_id, d.id, l.logged_on desc, l.id desc
  ) x
  order by x.logged_on desc, x.log_id desc
  limit 900;
$$;
revoke execute on function public.strain_shops(bigint[]) from public, anon;
grant execute on function public.strain_shops(bigint[]) to authenticated;
notify pgrst, 'reload schema';
