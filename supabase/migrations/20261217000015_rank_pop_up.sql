-- "Which do you like more?" pop-up (Beli-style ranking).
-- After a log gets a heart rating, the person compares it with their other logs that have
-- the same number of hearts, and the answer places it in order among them.
-- rank_score: higher = liked more, only compared within one person's logs with the same hearts.
-- Null = not placed yet (sorted after placed ones).

alter table public.strain_logs add column rank_score double precision;

-- Existing logs start in date order inside each heart rating (newest highest).
update public.strain_logs l set rank_score = -r.n
from (
  select id, row_number() over (partition by user_id, hearts order by logged_on desc, id desc) as n
  from public.strain_logs where hearts is not null
) r
where r.id = l.id;

create index strain_logs_rank_idx on public.strain_logs (user_id, hearts, rank_score desc);

-- A new heart rating means a new place in line, so the old place is cleared.
create function public.clear_rank_on_new_hearts() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.hearts is distinct from old.hearts then
    new.rank_score := null;
  end if;
  return new;
end;
$$;
create trigger strain_logs_clear_rank before update of hearts on public.strain_logs
  for each row execute function public.clear_rank_on_new_hearts();

-- Places a log after the comparisons: between the log it beat (below) and the one that beat it (above),
-- or level with one when the person "Can't Decide". With no neighbors it is simply ranked.
create function public.place_log_rank(log bigint, above bigint default null, below bigint default null, tied_with bigint default null)
returns double precision
language plpgsql security invoker set search_path = '' as $$
declare
  uid uuid := auth.uid();
  h smallint;
  hi double precision;
  lo double precision;
  score double precision;
begin
  if uid is null then
    raise exception 'Not signed in';
  end if;
  select hearts into h from public.strain_logs where id = log and user_id = uid;
  if h is null then
    raise exception 'Entry not found';
  end if;
  if tied_with is not null then
    select rank_score into score from public.strain_logs
      where id = tied_with and user_id = uid and hearts = h and id <> log;
  else
    select rank_score into hi from public.strain_logs where id = above and user_id = uid and hearts = h and id <> log;
    select rank_score into lo from public.strain_logs where id = below and user_id = uid and hearts = h and id <> log;
    score := case
      when hi is not null and lo is not null then (hi + lo) / 2
      when hi is not null then hi - 1
      when lo is not null then lo + 1
    end;
  end if;
  update public.strain_logs set rank_score = coalesce(score, 0) where id = log and user_id = uid;
  return coalesce(score, 0);
end;
$$;
revoke execute on function public.place_log_rank(bigint, bigint, bigint, bigint) from public, anon;
grant execute on function public.place_log_rank(bigint, bigint, bigint, bigint) to authenticated;
