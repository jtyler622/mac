-- Site chatbot (JT, 2026-12-26): settings and spending limits. Safe to run twice.
-- The AI key itself never goes in the database. It is the ANTHROPIC_API_KEY secret in Amplify.

-- To change these: Supabase > Table Editor > ai_settings.
create table if not exists public.ai_settings (
  id boolean primary key default true check (id),
  -- Turns the chatbot off for everyone, without touching the key.
  chat_on boolean not null default true,
  -- claude-haiku-5-5 (cheapest), claude-sonnet-5-6 or claude-opus-5-6 (smartest, costs the most).
  chat_model text not null default 'claude-opus-5-6'
    check (chat_model in ('claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6')),
  -- Questions one person can ask per day, and the whole site per month (New York time).
  chat_per_person_per_day integer not null default 20 check (chat_per_person_per_day >= 0),
  chat_site_per_month integer not null default 1000 check (chat_site_per_month >= 0)
);
insert into public.ai_settings (id) values (true) on conflict do nothing;
alter table public.ai_settings enable row level security;
revoke all on public.ai_settings from anon, authenticated;

-- How many questions each person asked each day. The questions themselves are never saved.
create table if not exists public.ai_chat_use (
  user_id uuid not null references public.profiles (id) on delete cascade,
  used_on date not null,
  questions integer not null default 0,
  primary key (user_id, used_on)
);
create index if not exists ai_chat_use_day on public.ai_chat_use (used_on);
alter table public.ai_chat_use enable row level security;
revoke all on public.ai_chat_use from anon, authenticated;

-- Counts one question before the AI is called, so the limits hold even if someone skips the website's
-- own button. status: ok, off, no_profile, daily_limit or monthly_limit.
create or replace function public.ai_chat_start()
returns table (status text, model text, questions_left integer)
language plpgsql security definer set search_path = '' as $$
declare
  s public.ai_settings;
  me uuid := auth.uid();
  today date := (now() at time zone 'America/New_York')::date;
  mine integer;
begin
  if me is null or not exists (select 1 from public.profiles p where p.id = me) then
    return query select 'no_profile', null::text, 0;
    return;
  end if;
  -- One at a time, so a burst of questions can't slip past the limits.
  select * into s from public.ai_settings for update;
  if s.id is null or not s.chat_on then
    return query select 'off', null::text, 0;
    return;
  end if;
  mine := coalesce((select u.questions from public.ai_chat_use u where u.user_id = me and u.used_on = today), 0);
  if mine >= s.chat_per_person_per_day then
    return query select 'daily_limit', null::text, 0;
    return;
  end if;
  if (select coalesce(sum(u.questions), 0) from public.ai_chat_use u where u.used_on >= date_trunc('month', today)::date) >= s.chat_site_per_month then
    return query select 'monthly_limit', null::text, 0;
    return;
  end if;
  insert into public.ai_chat_use as u (user_id, used_on, questions) values (me, today, 1)
    on conflict (user_id, used_on) do update set questions = u.questions + 1;
  return query select 'ok', s.chat_model, s.chat_per_person_per_day - mine - 1;
end;
$$;
revoke execute on function public.ai_chat_start() from public, anon;
grant execute on function public.ai_chat_start() to authenticated;
