-- Milestone 4: the Strain Journal.

-- Strains people add themselves when a name isn't in the list yet.
alter table public.strains add column added_by uuid references public.profiles (id) on delete set null;

-- Adds a strain name, or returns the existing one if the name is already there
-- (ignoring case and extra spaces). Runs with the owner's rights because users
-- can't write the strain list directly.
create function public.add_strain(strain_name text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  clean text := regexp_replace(btrim(coalesce(strain_name, '')), '\s+', ' ', 'g');
  found_id bigint;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if char_length(clean) not between 2 and 60 then
    raise exception 'Strain names are 2 to 60 characters';
  end if;
  select s.id into found_id from public.strains s where lower(s.name) = lower(clean);
  if found_id is not null then
    return found_id;
  end if;
  insert into public.strains (name, added_by) values (clean, auth.uid()) returning id into found_id;
  return found_id;
end;
$$;
revoke execute on function public.add_strain(text) from public, anon;
grant execute on function public.add_strain(text) to authenticated;

-- Saves a journal entry and its terpenes, feelings and activities in one step.
-- Pass entry_id to edit an existing entry; leave it null to add a new one.
-- Runs as the signed-in user, so users can only write their own entries.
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
  activity_ids integer[]
) returns bigint
language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  saved_id bigint;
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
  if cardinality(coalesce(terpene_ids, '{}')) > 5
     or cardinality(coalesce(effect_ids, '{}')) > 5
     or cardinality(coalesce(activity_ids, '{}')) > 5 then
    raise exception 'Pick up to 5 of each';
  end if;

  if entry_id is null then
    insert into public.strain_logs
      (user_id, strain_id, logged_on, type, brand, dispensary_name, dispensary_city, dispensary_state, hearts, notes)
    values
      (uid, strain, coalesce(logged, current_date), strain_kind, nullif(btrim(brand_name), ''), nullif(btrim(dispensary), ''),
       nullif(btrim(city), ''), nullif(btrim(state_code), ''), heart_count, nullif(btrim(note), ''))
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
      notes = nullif(btrim(note), '')
    where id = entry_id and user_id = uid
    returning id into saved_id;
    if saved_id is null then
      raise exception 'Entry not found';
    end if;
  end if;

  insert into public.log_tags (log_id, kind, terpene_id)
    select saved_id, 'terpene', unnest(coalesce(terpene_ids, '{}'));
  insert into public.log_tags (log_id, kind, effect_id)
    select saved_id, 'effect', unnest(coalesce(effect_ids, '{}'));
  insert into public.log_tags (log_id, kind, activity_id)
    select saved_id, 'activity', unnest(coalesce(activity_ids, '{}'));
  return saved_id;
end;
$$;
grant execute on function public.save_strain_log(bigint, bigint, date, public.strain_type, text, text, text, text, smallint, text, integer[], integer[], integer[]) to authenticated;

-- Each terpene logged on a strain counts toward that strain's terpenes for that
-- brand, so strain terpene data grows from what people log.
create function public.count_logged_terpene() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  tag public.log_tags := coalesce(new, old);
  log_row public.strain_logs;
  change integer := case when tg_op = 'INSERT' then 1 else -1 end;
begin
  if tag.kind <> 'terpene' then
    return null;
  end if;
  select * into log_row from public.strain_logs where id = tag.log_id;
  if log_row.id is null then
    return null; -- the whole entry is being deleted
  end if;
  insert into public.strain_terpenes (strain_id, brand, terpene_id, source, log_count)
  values (log_row.strain_id, log_row.brand, tag.terpene_id, 'user', greatest(change, 0))
  on conflict (strain_id, brand, terpene_id) do update
    set log_count = greatest(public.strain_terpenes.log_count + change, 0), updated_at = now();
  return null;
end;
$$;
create trigger log_tags_count_terpenes
  after insert or delete on public.log_tags
  for each row execute function public.count_logged_terpene();

-- Deleting an entry removes its tags first, so its terpene counts come off too.
create function public.remove_log_tags() returns trigger
language plpgsql set search_path = '' as $$
begin
  delete from public.log_tags where log_id = old.id;
  return old;
end;
$$;
create trigger strain_logs_remove_tags
  before delete on public.strain_logs
  for each row execute function public.remove_log_tags();
