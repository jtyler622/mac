-- Log a strain: up to 6 terpenes and 12 smells (were 5 and 10), and an optional
-- percentage for each terpene (from the label or lab report).

alter table public.log_tags add column percent numeric(5, 2) check (percent > 0 and percent <= 100);

alter table public.strain_logs drop constraint if exists strain_logs_smells_check;
alter table public.strain_logs add constraint strain_logs_smells_check check (cardinality(smells) <= 12);

drop function if exists public.save_strain_log(bigint, bigint, date, public.strain_type, text, text, text, text, smallint, text, integer[], integer[], integer[], text[]);

create function public.save_strain_log(
  entry_id bigint,
  strain bigint,
  logged date,
  strain_kind public.strain_type,
  brand_name text,
  dispensary text,
  city text,
  state_code text,
  heart_count smallint,
  note text,
  terpene_ids integer[],
  effect_ids integer[],
  activity_ids integer[],
  smell_words text[] default '{}',
  terpene_percents numeric[] default '{}'
) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  saved_id bigint;
  clean_smells text[];
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  if heart_count is not null and heart_count not between 1 and 5 then
    raise exception 'Ratings are 1 to 5 hearts';
  end if;
  if logged is not null and logged > current_date + 1 then
    raise exception 'That date is in the future';
  end if;
  if cardinality(coalesce(terpene_ids, '{}')) > 6
     or cardinality(coalesce(effect_ids, '{}')) > 10
     or cardinality(coalesce(activity_ids, '{}')) > 5 then
    raise exception 'Pick up to 6 terpenes, 10 feelings and 5 activities';
  end if;
  -- Smells: trimmed, 1 to 30 characters each, no repeats, up to 12, in the order given.
  clean_smells := coalesce(array(
    select y.s from (
      select distinct on (lower(x.s)) x.s, x.ord
      from (select btrim(w) as s, ord from unnest(coalesce(smell_words, '{}')) with ordinality as u(w, ord)) x
      where char_length(x.s) between 1 and 30
      order by lower(x.s), x.ord
    ) y order by y.ord limit 12), '{}');

  if entry_id is null then
    insert into public.strain_logs
      (user_id, strain_id, logged_on, type, brand, dispensary_name, dispensary_city, dispensary_state, hearts, notes, smells)
    values
      (uid, strain, coalesce(logged, current_date), strain_kind, nullif(btrim(brand_name), ''), nullif(btrim(dispensary), ''),
       nullif(btrim(city), ''), nullif(btrim(state_code), ''), heart_count, nullif(btrim(note), ''), clean_smells)
    returning id into saved_id;
  else
    -- Remove the old tags first, so terpene counts come off the old strain and brand.
    delete from public.log_tags lt
      using public.strain_logs l
      where lt.log_id = l.id and l.id = entry_id and l.user_id = uid;
    update public.strain_logs set
      strain_id = strain,
      logged_on = coalesce(logged, logged_on),
      type = strain_kind,
      brand = nullif(btrim(brand_name), ''),
      dispensary_name = nullif(btrim(dispensary), ''),
      dispensary_city = nullif(btrim(city), ''),
      dispensary_state = nullif(btrim(state_code), ''),
      hearts = heart_count,
      notes = nullif(btrim(note), ''),
      smells = clean_smells
    where id = entry_id and user_id = uid
    returning id into saved_id;
    if saved_id is null then
      raise exception 'Entry not found';
    end if;
  end if;

  -- terpene_percents lines up with terpene_ids; a blank (null) or 0 means no percentage given.
  insert into public.log_tags (log_id, kind, terpene_id, percent)
    select saved_id, 'terpene', t.id,
      case when (coalesce(terpene_percents, '{}'))[t.ord] > 0 and (coalesce(terpene_percents, '{}'))[t.ord] <= 100
           then round((coalesce(terpene_percents, '{}'))[t.ord], 2) end
    from unnest(coalesce(terpene_ids, '{}')) with ordinality as t(id, ord);
  insert into public.log_tags (log_id, kind, effect_id)
    select saved_id, 'effect', unnest(coalesce(effect_ids, '{}'));
  insert into public.log_tags (log_id, kind, activity_id)
    select saved_id, 'activity', unnest(coalesce(activity_ids, '{}'));
  return saved_id;
end;
$$;
grant execute on function public.save_strain_log(bigint, bigint, date, public.strain_type, text, text, text, text, smallint, text, integer[], integer[], integer[], text[], numeric[]) to authenticated;

-- Percentages go into the terpene log too.
create or replace function public.log_terpene_observation() returns trigger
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
    insert into public.terpene_observations (strain_id, brand, dispensary_id, state, terpene_id, percent, source, log_id, tested_on)
    select l.strain_id, l.brand, l.dispensary_id, l.dispensary_state, tag.terpene_id, tag.percent, 'log', l.id, l.logged_on
    from public.strain_logs l where l.id = tag.log_id;
  end if;
  return null;
end;
$$;
