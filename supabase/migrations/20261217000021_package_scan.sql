-- Package scan: a journal entry can carry the lab report (COA) its package's QR code led to.
-- The terpenes read off that report also go into the terpene log as lab-tested ('scan') reports,
-- tied to the strain, brand, shop, test date and batch, so suggestions get better with every scan.

alter table public.strain_logs
  add column if not exists coa_url text check (coa_url is null or (coa_url ~ '^https?://' and length(coa_url) <= 500)),
  add column if not exists lab_tested_on date,
  add column if not exists lab_batch text check (lab_batch is null or length(lab_batch) <= 60);

create or replace function public.record_package_scan(
  log bigint,
  coa text,
  tested date default null,
  lot text default null,
  terps jsonb default '[]'::jsonb   -- [{ "terpene_id": 1, "percent": 0.52 }, ...], highest first
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
  entry public.strain_logs;
begin
  select * into entry from public.strain_logs l where l.id = log and l.user_id = me;
  if entry.id is null then raise exception 'not your entry'; end if;
  if coa is not null and (coa !~ '^https?://' or length(coa) > 500) then raise exception 'bad link'; end if;
  if tested is not null and (tested > current_date or tested < date '2015-01-01') then tested := null; end if;

  update public.strain_logs l
     set coa_url = coa, lab_tested_on = tested, lab_batch = nullif(left(trim(lot), 60), '')
   where l.id = entry.id;

  delete from public.terpene_observations o where o.log_id = entry.id and o.source = 'scan';
  insert into public.terpene_observations
    (strain_id, brand, dispensary_id, state, terpene_id, rank, percent, batch, tested_on, source, source_note, log_id)
  select entry.strain_id, nullif(entry.brand, ''), entry.dispensary_id, nullif(entry.dispensary_state, ''),
         t.id, x.ord::smallint,
         case when (x.item ->> 'percent') ~ '^[0-9]+(\.[0-9]+)?$' and (x.item ->> 'percent')::numeric between 0.001 and 30
              then round((x.item ->> 'percent')::numeric, 3) end,
         nullif(left(trim(lot), 60), ''), tested, 'scan', 'package QR lab report', entry.id
    from jsonb_array_elements(case when jsonb_typeof(terps) = 'array' then terps else '[]'::jsonb end)
           with ordinality as x(item, ord)
    join public.terpenes t on t.id = case when (x.item ->> 'terpene_id') ~ '^[0-9]+$' then (x.item ->> 'terpene_id')::int end
   where x.ord <= 12;
end $$;

revoke all on function public.record_package_scan(bigint, text, date, text, jsonb) from public, anon;
grant execute on function public.record_package_scan(bigint, text, date, text, jsonb) to authenticated;
