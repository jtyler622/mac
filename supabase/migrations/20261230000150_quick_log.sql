-- Quicker strain logging and automatic ratings (JT, 2026-12-29).
-- 1. Someone logs just a strain name and "Smoked", "Smoking" or "Edible". Later (20 minutes, or 30 for an
--    edible) the site asks how they feel. Phone notifications for this are planned for later.
-- 2. A strain with no hearts gets a rating from "Which Do You Like More?" picks. Hearts given by hand always win.
-- Safe to run twice.

-- ---------------------------------------------------------------------------
-- 1. Check-ins
-- ---------------------------------------------------------------------------
-- Private: how somebody consumes never shows to anyone else.
create table if not exists public.check_ins (
  log_id bigint primary key references public.strain_logs (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  method text not null check (method in ('smoked', 'smoking', 'edible')),
  started_at timestamptz not null default now(),
  ask_at timestamptz not null,
  done_at timestamptz
);
create index if not exists check_ins_user_idx on public.check_ins (user_id, ask_at) where done_at is null;
alter table public.check_ins enable row level security;
drop policy if exists "Users see their own check-ins" on public.check_ins;
create policy "Users see their own check-ins" on public.check_ins
  for select to authenticated using (user_id = (select auth.uid()));
revoke all on public.check_ins from anon, authenticated;
grant select on public.check_ins to authenticated;

create or replace function public.start_check_in(log bigint, how text)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  due timestamptz := now() + case when how = 'edible' then interval '30 minutes' else interval '20 minutes' end;
begin
  if not exists (select 1 from public.strain_logs l where l.id = log and l.user_id = auth.uid()) then
    raise exception 'Entry not found';
  end if;
  insert into public.check_ins (log_id, user_id, method, ask_at) values (log, auth.uid(), how, due)
  on conflict (log_id) do nothing;
  return due;
end $$;

-- "Not yet": asks again in 30 minutes, and stops about 3 hours after the edible. Null = no more asking.
create or replace function public.snooze_check_in(log bigint)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  c public.check_ins;
begin
  select * into c from public.check_ins x where x.log_id = log and x.user_id = auth.uid() and x.done_at is null for update;
  if c.log_id is null then return null; end if;
  if now() + interval '30 minutes' > c.started_at + interval '3 hours 15 minutes' then
    update public.check_ins set done_at = now() where log_id = log;
    return null;
  end if;
  update public.check_ins set ask_at = now() + interval '30 minutes' where log_id = log returning * into c;
  return c.ask_at;
end $$;

create or replace function public.finish_check_in(log bigint)
returns void
language sql security definer set search_path = '' as $$
  update public.check_ins set done_at = now() where log_id = log and user_id = auth.uid() and done_at is null;
$$;

-- Saves the answer to "How do you feel?" onto the entry, leaving everything else on it alone.
create or replace function public.save_check_in(log bigint, effect_ids integer[], heart_count smallint default null, note text default null)
returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if heart_count is not null and heart_count not between 1 and 5 then
    raise exception 'Ratings are 1 to 5 hearts';
  end if;
  if cardinality(coalesce(effect_ids, '{}')) > 10 then
    raise exception 'Pick up to 10 feelings';
  end if;
  update public.strain_logs l set
    hearts = coalesce(heart_count, l.hearts),
    hearts_auto = case when heart_count is null then l.hearts_auto else false end,
    notes = coalesce(nullif(btrim(note), ''), l.notes)
  where l.id = log and l.user_id = auth.uid();
  if not found then
    raise exception 'Entry not found';
  end if;
  delete from public.log_tags t where t.log_id = log and t.kind = 'effect';
  insert into public.log_tags (log_id, kind, effect_id) select distinct log, 'effect'::public.tag_kind, x from unnest(coalesce(effect_ids, '{}')) x;
  perform public.finish_check_in(log);
end $$;

-- ---------------------------------------------------------------------------
-- 2. Automatic ratings
-- ---------------------------------------------------------------------------
-- True when the hearts came from comparisons instead of being given by hand.
alter table public.strain_logs add column if not exists hearts_auto boolean not null default false;

-- A new heart rating means a new place in line, and hearts changed by hand stop being automatic.
create or replace function public.clear_rank_on_new_hearts() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.hearts is distinct from old.hearts then
    new.rank_score := null;
    if new.hearts_auto = old.hearts_auto then
      new.hearts_auto := false;
    end if;
  end if;
  return new;
end;
$$;

-- Rates an entry that has no hearts from "Which Do You Like More?".
-- above = the closest one liked more, below = the closest one liked less, tied_with = "Can't Decide".
-- The rating comes from the nearest hearts given by hand: between a 5 and a 3 is a 4, better than
-- everything is one more, worse than everything is one less. Returns the hearts.
create or replace function public.place_log_auto(log bigint, above bigint default null, below bigint default null, tied_with bigint default null)
returns smallint
language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  a public.strain_logs;
  b public.strain_logs;
  t public.strain_logs;
  by_hand_above integer;
  by_hand_below integer;
  h integer;
  score double precision := 0;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  perform 1 from public.strain_logs l where l.id = log and l.user_id = uid and l.hearts is null for update;
  if not found then
    raise exception 'That entry already has a rating';
  end if;
  select * into a from public.strain_logs l where l.id = above and l.user_id = uid and l.id <> log;
  select * into b from public.strain_logs l where l.id = below and l.user_id = uid and l.id <> log;
  select * into t from public.strain_logs l where l.id = tied_with and l.user_id = uid and l.id <> log;
  if a.id is null and b.id is null and t.id is null then
    raise exception 'Nothing to compare with';
  end if;

  if t.id is not null and t.hearts is not null then
    h := t.hearts;
    score := coalesce(t.rank_score, 0);
  elsif coalesce(t.id, a.id, b.id) is not null and coalesce(t.hearts, a.hearts, b.hearts) is null then
    -- Nothing is rated yet, so both get their first rating: 4 for the winner, 3 for the other or for a tie.
    h := case when b.id is not null then 4 else 3 end;
    update public.strain_logs l set hearts = case when a.id is not null then 4 else 3 end, hearts_auto = true
      where l.id = coalesce(t.id, a.id, b.id);
    update public.strain_logs l set rank_score = 0 where l.id = coalesce(t.id, a.id, b.id);
  else
    select min(l.hearts) into by_hand_above from public.strain_logs l
      where l.user_id = uid and not l.hearts_auto and a.hearts is not null
        and (l.hearts > a.hearts or (l.hearts = a.hearts and l.rank_score >= a.rank_score));
    select max(l.hearts) into by_hand_below from public.strain_logs l
      where l.user_id = uid and not l.hearts_auto and b.hearts is not null
        and (l.hearts < b.hearts or (l.hearts = b.hearts and l.rank_score <= b.rank_score));
    h := case
      when by_hand_above is not null and by_hand_below is not null then (by_hand_above + by_hand_below) / 2
      when by_hand_above is not null then by_hand_above - 1
      when by_hand_below is not null then by_hand_below + 1
      else coalesce(b.hearts, a.hearts)
    end;
    -- Never past its neighbors, so the order always matches the picks.
    h := least(greatest(h, coalesce(b.hearts, 1)), coalesce(a.hearts, 5));
    score := case
      when a.hearts = h and b.hearts = h then (a.rank_score + b.rank_score) / 2
      when a.hearts = h then a.rank_score - 1
      when b.hearts = h then b.rank_score + 1
      else 0
    end;
  end if;
  update public.strain_logs l set hearts = h, hearts_auto = true where l.id = log;
  update public.strain_logs l set rank_score = coalesce(score, 0) where l.id = log;
  return h;
end $$;

-- Supabase gives new functions to everyone by default, so each one is closed first, then opened to members.
revoke execute on function public.start_check_in(bigint, text), public.snooze_check_in(bigint), public.finish_check_in(bigint),
  public.save_check_in(bigint, integer[], smallint, text), public.place_log_auto(bigint, bigint, bigint, bigint)
  from public, anon, authenticated;
grant execute on function public.start_check_in(bigint, text), public.snooze_check_in(bigint), public.finish_check_in(bigint),
  public.save_check_in(bigint, integer[], smallint, text), public.place_log_auto(bigint, bigint, bigint, bigint)
  to authenticated;

notify pgrst, 'reload schema';
