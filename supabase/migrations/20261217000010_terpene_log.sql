-- Terpene log: every report of a strain's terpenes, with where it came from.
-- It grows on its own: each terpene on each journal entry adds a row (with the brand and
-- dispensary on that entry). Lab tests and, later, label scans add rows too.
-- The Log a strain form uses it to fill in terpenes once a strain (and shop) is picked.

create table public.terpene_observations (
  id bigint generated always as identity primary key,
  strain_id bigint not null references public.strains (id) on delete cascade,
  brand text,
  dispensary_id bigint references public.dispensaries (id) on delete set null,
  state text,
  terpene_id smallint not null references public.terpenes (id) on delete cascade,
  rank smallint,                              -- 1 = the top terpene on a lab test, when known
  percent numeric(6, 3),                      -- share of the product's weight, when known
  batch text,                                 -- lot or batch number, when known
  tested_on date,
  source text not null check (source in ('log', 'lab', 'scan', 'team')),
  source_note text,                           -- e.g. 'Cannlytics (CC BY 4.0), CT'
  log_id bigint references public.strain_logs (id) on delete cascade,
  created_at timestamptz not null default now()
);
create index terpene_observations_strain_idx on public.terpene_observations (strain_id);
create index terpene_observations_log_idx on public.terpene_observations (log_id) where log_id is not null;
-- Only the functions below read it, and only in totals, so nobody sees whose entry a row came from.
alter table public.terpene_observations enable row level security;

-- Each terpene picked on a journal entry is one report.
create function public.log_terpene_observation() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  tag public.log_tags := coalesce(new, old);
begin
  if tag.kind <> 'terpene' then
    return null;
  end if;
  if tg_op = 'DELETE' then
    delete from public.terpene_observations o where o.log_id = tag.log_id and o.terpene_id = tag.terpene_id;
  else
    insert into public.terpene_observations (strain_id, brand, dispensary_id, state, terpene_id, source, log_id, tested_on)
    select l.strain_id, l.brand, l.dispensary_id, l.dispensary_state, tag.terpene_id, 'log', l.id, l.logged_on
    from public.strain_logs l where l.id = tag.log_id;
  end if;
  return null;
end;
$$;
create trigger log_tags_terpene_observations
  after insert or delete on public.log_tags
  for each row execute function public.log_terpene_observation();

-- Entries logged before this log existed.
insert into public.terpene_observations (strain_id, brand, dispensary_id, state, terpene_id, source, log_id, tested_on)
select l.strain_id, l.brand, l.dispensary_id, l.dispensary_state, lt.terpene_id, 'log', l.id, l.logged_on
from public.log_tags lt join public.strain_logs l on l.id = lt.log_id
where lt.kind = 'terpene';

-- The terpenes to fill in for a strain, using the closest match that has any reports:
--   1. this strain, this brand, at this shop
--   2. this strain at this shop
--   3. this strain from this brand (or from the shop's own brand, e.g. Curaleaf at Curaleaf)
--   4. this strain anywhere
-- Returns up to 5 terpenes, most reported first, and a short note on what it's based on.
create function public.suggest_terpenes(strain bigint, brand_name text default null, shop_name text default null)
returns table (terpene_id smallint, reports integer, basis text, lab_tests boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  b text := nullif(lower(btrim(coalesce(brand_name, ''))), '');
  s text := nullif(lower(btrim(coalesce(shop_name, ''))), '');
  shop_brand text := nullif(lower(btrim(split_part(coalesce(shop_name, ''), ' ', 1))), '');
  tier integer;
  note text;
begin
  for tier in 1..4 loop
    if (tier = 1 and (b is null or s is null)) or (tier = 2 and s is null) or (tier = 3 and b is null and s is null) then
      continue;
    end if;
    return query
      with picked as (
        select o.*
        from public.terpene_observations o
        left join public.dispensaries d on d.id = o.dispensary_id
        where o.strain_id = strain
          and case tier
            when 1 then lower(o.brand) like b || '%' and lower(d.name) = s
            when 2 then lower(d.name) = s
            when 3 then (b is not null and lower(o.brand) like b || '%')
                     or (b is null and char_length(shop_brand) >= 4 and lower(o.brand) like shop_brand || '%')
            else true
          end
      )
      select p.terpene_id,
             count(distinct coalesce('log' || p.log_id, 'row' || p.id))::integer,
             case tier
               when 1 then 'this strain from ' || btrim(brand_name) || ' at ' || btrim(shop_name)
               when 2 then 'this strain at ' || btrim(shop_name)
               when 3 then 'this strain from ' || coalesce(nullif(btrim(brand_name), ''), initcap(shop_brand))
               else 'this strain'
             end,
             bool_or(p.source = 'lab')
      from picked p
      group by p.terpene_id
      order by 2 desc, avg(coalesce(p.rank, 3)), p.terpene_id
      limit 5;
    if found then
      return;
    end if;
  end loop;
end;
$$;
revoke execute on function public.suggest_terpenes(bigint, text, text) from public, anon;
grant execute on function public.suggest_terpenes(bigint, text, text) to authenticated;

-- Demo accounts: sample people and entries so the Feed isn't empty while testing.
-- All of them can be removed at once before launch (setup/supabase-demo-remove.sql).
alter table public.profiles add column is_demo boolean not null default false;
