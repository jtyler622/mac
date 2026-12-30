-- Phone and browser notifications for "How do you feel?" (JT, 2026-12-29). Needs 20261230000150_quick_log.sql first.
-- Safe to run twice. Run it once the site update that comes with it is live.
-- It starts a once-a-minute timer inside Supabase (free), which contacts the site only when somebody's
-- notification is due. To stop all notifications: select cron.unschedule('check-ins');

-- When a check-in's notification went out. Asking again ("Not yet") clears it, so the next one goes out too.
alter table public.check_ins add column if not exists sent_at timestamptz;
create or replace function public.check_in_asks_again() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.ask_at is distinct from old.ask_at then
    new.sent_at := null;
  end if;
  return new;
end $$;
drop trigger if exists check_ins_ask_again on public.check_ins;
create trigger check_ins_ask_again before update of ask_at on public.check_ins
  for each row execute function public.check_in_asks_again();
create index if not exists check_ins_due_idx on public.check_ins (ask_at) where done_at is null and sent_at is null;

create table if not exists public.push_subscriptions (
  endpoint text primary key check (char_length(endpoint) <= 1000),
  user_id uuid not null references public.profiles (id) on delete cascade,
  p256dh text not null check (char_length(p256dh) <= 200),
  auth text not null check (char_length(auth) <= 100),
  created_at timestamptz not null default now(),
  -- Only the browsers' own notification services, so the site can't be pointed at anything else.
  constraint push_subscriptions_known_service check (
    endpoint ~ '^https://([a-z0-9-]+\.)*(fcm\.googleapis\.com|push\.services\.mozilla\.com|push\.apple\.com|notify\.windows\.com)/'
  )
);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from anon, authenticated;

-- The site's address, the password the timer uses with it, and the notification keys (the site makes
-- those itself the first time the timer calls). Nobody can read this table through the site.
create table if not exists public.push_settings (
  id boolean primary key default true check (id),
  site_url text not null default 'https://www.connectandsesh.com',
  secret text not null default replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''),
  public_key text,
  private_key text
);
alter table public.push_settings enable row level security;
revoke all on public.push_settings from anon, authenticated;
insert into public.push_settings (id) values (true) on conflict do nothing;

create or replace function public.push_public_key()
returns text
language sql stable security definer set search_path = '' as $$
  select s.public_key from public.push_settings s;
$$;

-- Remembers this browser for the signed-in person (a shared phone moves to whoever turned it on last).
create or replace function public.save_push(push_endpoint text, push_p256dh text, push_auth text)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  insert into public.push_subscriptions (endpoint, user_id, p256dh, auth) values (push_endpoint, auth.uid(), push_p256dh, push_auth)
  on conflict (endpoint) do update set user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth, created_at = now();
  -- Up to 10 devices each; the oldest drop off.
  delete from public.push_subscriptions s where s.user_id = auth.uid() and s.endpoint not in (
    select k.endpoint from public.push_subscriptions k where k.user_id = auth.uid() order by k.created_at desc, k.endpoint limit 10);
end $$;

create or replace function public.remove_push(push_endpoint text)
returns void
language sql security definer set search_path = '' as $$
  delete from public.push_subscriptions where endpoint = push_endpoint and user_id = auth.uid();
$$;

-- The next three are for the site's own server, which proves itself with the timer's password.
create or replace function public.push_keys(pass text, new_public text default null, new_private text default null)
returns table (public_key text, private_key text)
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.push_settings s where s.secret = pass) then
    raise exception 'Not allowed';
  end if;
  update public.push_settings s set public_key = new_public, private_key = new_private
    where s.public_key is null and new_public is not null and new_private is not null;
  return query select s.public_key, s.private_key from public.push_settings s;
end $$;

-- Hands over the notifications that are due, once each. Anything over 2 hours late is left for the site to ask.
create or replace function public.take_due_pushes(pass text)
returns table (log_id bigint, method text, endpoint text, p256dh text, auth text)
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.push_settings s where s.secret = pass) then
    raise exception 'Not allowed';
  end if;
  return query
    with due as (
      select c.log_id from public.check_ins c
      where c.done_at is null and c.sent_at is null and c.ask_at <= now() and c.ask_at > now() - interval '2 hours'
        and exists (select 1 from public.push_subscriptions s where s.user_id = c.user_id)
      order by c.ask_at limit 100 for update skip locked
    ), taken as (
      update public.check_ins c set sent_at = now() from due where c.log_id = due.log_id returning c.log_id, c.user_id, c.method
    )
    select t.log_id, t.method, s.endpoint, s.p256dh, s.auth from taken t join public.push_subscriptions s on s.user_id = t.user_id;
end $$;

create or replace function public.drop_pushes(pass text, gone text[])
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.push_settings s where s.secret = pass) then
    raise exception 'Not allowed';
  end if;
  delete from public.push_subscriptions s where s.endpoint = any(gone);
end $$;

-- Runs every minute. Contacts the site only when a notification is due (or the keys still need making).
create or replace function public.ping_check_ins()
returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  s public.push_settings;
begin
  select * into s from public.push_settings;
  if s.public_key is null then
    if extract(minute from now())::integer % 5 <> 0 then return false; end if;
  elsif not exists (
    select 1 from public.check_ins c
    where c.done_at is null and c.sent_at is null and c.ask_at <= now() and c.ask_at > now() - interval '2 hours'
      and exists (select 1 from public.push_subscriptions p where p.user_id = c.user_id)
  ) then
    return false;
  end if;
  execute 'select net.http_post(url := $1, headers := $2, body := ''{}''::jsonb, timeout_milliseconds := 20000)'
    using s.site_url || '/api/check-ins', jsonb_build_object('Content-Type', 'application/json', 'Authorization', 'Bearer ' || s.secret);
  return true;
end $$;

-- Supabase gives new functions to everyone by default, so each one is closed first, then opened to who needs it.
revoke execute on function public.push_public_key(), public.save_push(text, text, text), public.remove_push(text),
  public.push_keys(text, text, text), public.take_due_pushes(text), public.drop_pushes(text, text[]), public.ping_check_ins()
  from public, anon, authenticated;
grant execute on function public.push_public_key(), public.save_push(text, text, text), public.remove_push(text) to authenticated;
grant execute on function public.push_keys(text, text, text), public.take_due_pushes(text), public.drop_pushes(text, text[]) to anon;

-- The timer. Skipped where these extensions don't exist (the test database).
do $do$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') and exists (select 1 from pg_available_extensions where name = 'pg_net') then
    create extension if not exists pg_cron;
    create extension if not exists pg_net;
    perform cron.schedule('check-ins', '* * * * *', 'select public.ping_check_ins()');
    -- The timer keeps a diary of every run; keep only the last day of it.
    perform cron.schedule('check-ins-tidy', '17 9 * * *', $sql$delete from cron.job_run_details where end_time < now() - interval '1 day'$sql$);
  end if;
end $do$;

notify pgrst, 'reload schema';
