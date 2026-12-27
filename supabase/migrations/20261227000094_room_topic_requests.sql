-- "Request a topic" for live seshes (JT, 2026-12-27; idea pinned 2026-12-26).
-- A topic gets added once enough different people ask for it (3 to start) AND a moderator or admin says OK.
-- Admins (JT) can add a requested topic before it reaches 3. Change the number with:
--   update public.room_settings set topic_requests_needed = 5;
-- Run after supabase-m9-room-text-word-check.sql. Safe to run twice.

alter table public.room_settings add column if not exists topic_requests_needed integer not null default 3
  check (topic_requests_needed between 1 and 50);

create table if not exists public.room_topic_requests (
  id bigint generated always as identity primary key,
  name text not null check (char_length(name) between 2 and 60),
  name_key text not null,
  user_id uuid not null references public.profiles (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'added', 'declined')),
  created_at timestamptz not null default now(),
  unique (name_key, user_id)
);
create index if not exists room_topic_requests_key_idx on public.room_topic_requests (name_key) where status = 'pending';
alter table public.room_topic_requests enable row level security;
revoke all on public.room_topic_requests from anon, authenticated;

-- "Late-Night  Talks!" and "late night talks" count as the same topic.
create or replace function public.topic_key(t text)
returns text language sql immutable set search_path = '' as $$
  select trim(regexp_replace(lower(t), '[^a-z0-9&]+', ' ', 'g'));
$$;

-- Returns 'requested:<asks so far>:<asks needed>', 'exists' (already a topic), 'already' (you asked already)
-- or 'declined' (a mod said no). Raises with a reason for bad words, sale talk or too many asks.
create or replace function public.request_room_topic(topic text)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  clean text := regexp_replace(trim(coalesce(topic, '')), '\s+', ' ', 'g');
  k text := public.topic_key(coalesce(topic, ''));
  problem text;
  asks integer;
begin
  if uid is null then raise exception 'Sign in to request a topic'; end if;
  if char_length(clean) < 2 or char_length(k) < 2 then raise exception 'Type the topic you''d like to chat about.'; end if;
  if char_length(clean) > 60 then raise exception 'Keep the topic under 60 characters.'; end if;
  problem := public.room_text_problem(clean);
  if problem is not null then raise exception '%', problem; end if;
  if exists (select 1 from public.room_topics t where public.topic_key(t.name) = k) then return 'exists'; end if;
  if exists (select 1 from public.room_topic_requests r where r.name_key = k and r.status = 'declined') then return 'declined'; end if;
  if exists (select 1 from public.room_topic_requests r where r.name_key = k and r.user_id = uid) then return 'already'; end if;
  if (select count(*) from public.room_topic_requests r where r.user_id = uid and r.created_at > now() - interval '1 day') >= 5 then
    raise exception 'That''s 5 topic requests today. Try again tomorrow.';
  end if;
  insert into public.room_topic_requests (name, name_key, user_id) values (clean, k, uid);
  select count(*) into asks from public.room_topic_requests r where r.name_key = k and r.status = 'pending';
  return 'requested:' || asks || ':' || (select topic_requests_needed from public.room_settings limit 1);
end;
$$;
revoke execute on function public.request_room_topic(text) from public, anon;
grant execute on function public.request_room_topic(text) to authenticated;

-- Moderators and admins: pending requests, most asked first. Everyone else gets nothing.
create or replace function public.room_topic_request_list()
returns table (name_key text, name text, asks integer, needed integer, first_asked timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.name_key,
         (array_agg(r.name order by r.created_at))[1],
         count(*)::integer,
         (select topic_requests_needed from public.room_settings limit 1),
         min(r.created_at)
  from public.room_topic_requests r
  where r.status = 'pending' and public.is_staff()
  group by r.name_key
  order by count(*) desc, min(r.created_at);
$$;
revoke execute on function public.room_topic_request_list() from public, anon;
grant execute on function public.room_topic_request_list() to authenticated;

-- Add or decline a requested topic. Returns 'added', 'declined' or 'needs_more' (moderators wait for enough asks).
-- Everyone who asked gets a notice either way.
create or replace function public.decide_room_topic(key text, approve boolean)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  asks integer;
  needed integer := (select topic_requests_needed from public.room_settings limit 1);
  topic_name text;
  is_admin boolean := exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin');
begin
  if not public.is_staff() then raise exception 'Only moderators can do that'; end if;
  select count(*), (array_agg(r.name order by r.created_at))[1] into asks, topic_name
    from public.room_topic_requests r where r.name_key = key and r.status = 'pending';
  if asks = 0 then raise exception 'That request isn''t waiting anymore'; end if;
  if not approve then
    update public.room_topic_requests set status = 'declined' where name_key = key and status = 'pending';
    insert into public.user_notices (user_id, kind, title, body)
      select r.user_id, 'topic_request', 'Topic request', 'Thanks for asking! "' || topic_name || '" won''t be added as a live sesh topic for now.'
      from public.room_topic_requests r where r.name_key = key and r.status = 'declined';
    return 'declined';
  end if;
  if asks < needed and not is_admin then return 'needs_more'; end if;
  insert into public.room_topics (name, sort)
    values (topic_name, coalesce((select max(sort) from public.room_topics), 0) + 1)
    on conflict (name) do nothing;
  update public.room_topic_requests set status = 'added' where name_key = key and status = 'pending';
  insert into public.user_notices (user_id, kind, title, body, link_label, link_href)
    select r.user_id, 'topic_request', 'Your topic was added!',
           '"' || topic_name || '" is now a live sesh topic. Start a Sesh Room about it.', 'Start a Sesh',
           '/rooms/start?topic=' || (select t.id from public.room_topics t where t.name = topic_name)
    from public.room_topic_requests r where r.name_key = key and r.status = 'added';
  return 'added';
end;
$$;
revoke execute on function public.decide_room_topic(text, boolean) from public, anon;
grant execute on function public.decide_room_topic(text, boolean) to authenticated;

notify pgrst, 'reload schema';
