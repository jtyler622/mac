-- Milestone 4 add-on: dispensary auto-fill on "Log a strain".
-- Shops come from official state license lists (New York first) and from shops people type in.

create table public.dispensaries (
  id bigint generated always as identity primary key,
  source_id text unique,                    -- e.g. 'ny-ocm:<location id>' for licensed shops; null for ones people add
  name text not null check (char_length(name) between 2 and 80),
  address text,
  city text,
  state text,
  zip text,
  lat double precision,                     -- center of the ZIP code, used to list nearby shops first
  lng double precision,
  added_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now()
);
create index dispensaries_name_idx on public.dispensaries (lower(name));
create unique index dispensaries_user_added_idx on public.dispensaries (lower(name), lower(coalesce(city, '')), lower(coalesce(state, '')))
  where source_id is null;

alter table public.dispensaries enable row level security;
create policy "Signed-in users can read dispensaries" on public.dispensaries for select to authenticated using (true);
-- No insert/update policy: shops are added by the seed or by the trigger below.

alter table public.strain_logs add column dispensary_id bigint references public.dispensaries (id) on delete set null;
create index strain_logs_dispensary_idx on public.strain_logs (dispensary_id);

-- Link each log to a shop by name, city and state. A licensed shop wins; otherwise the shop is added
-- to the list (once), so the next person can pick it too.
create or replace function public.link_log_dispensary()
returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  shop_name text := nullif(btrim(regexp_replace(coalesce(new.dispensary_name, ''), '\s+', ' ', 'g')), '');
  shop_city text := nullif(btrim(coalesce(new.dispensary_city, '')), '');
  shop_state text := nullif(btrim(coalesce(new.dispensary_state, '')), '');
  found bigint;
begin
  if shop_name is null or char_length(shop_name) < 2 then
    new.dispensary_id := null;
    return new;
  end if;

  select d.id into found
  from public.dispensaries d
  where lower(d.name) = lower(shop_name)
    and (shop_city is null or lower(coalesce(d.city, '')) = lower(shop_city))
    and (shop_state is null or lower(coalesce(d.state, '')) = lower(shop_state))
  order by (d.source_id is null), d.id
  limit 1;

  if found is null then
    insert into public.dispensaries (name, city, state, added_by)
    values (left(shop_name, 80), shop_city, shop_state, new.user_id)
    on conflict (lower(name), lower(coalesce(city, '')), lower(coalesce(state, ''))) where source_id is null
      do update set name = excluded.name
    returning id into found;
  end if;

  new.dispensary_id := found;
  return new;
end;
$$;

create trigger strain_logs_link_dispensary
  before insert or update of dispensary_name, dispensary_city, dispensary_state on public.strain_logs
  for each row execute function public.link_log_dispensary();
