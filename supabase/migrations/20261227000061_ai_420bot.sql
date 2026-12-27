-- AI-powered 420Bot (JT, 2026-12-26): the 420Bot accounts answer comments on their own posts and
-- write new thought starters. Starts OFF. An admin turns it on at /posts/420bot.
-- Run after supabase-m11-420bot.sql and supabase-m12-site-chatbot.sql. Safe to run twice.

create table if not exists public.bot_ai (
  id boolean primary key default true check (id),
  bot_on boolean not null default false,
  on_since timestamptz,
  model text not null default 'claude-opus-5-6'
    check (model in ('claude-haiku-5-5', 'claude-sonnet-5-6', 'claude-opus-5-6')),
  posts_per_day integer not null default 2 check (posts_per_day between 0 and 12),
  replies_per_day integer not null default 30 check (replies_per_day between 0 and 500),
  -- Every AI call counts, for replies and posts together.
  uses_per_month integer not null default 500 check (uses_per_month >= 0),
  -- Fingerprint of a password only the website's server knows, so nobody else can speak as 420Bot.
  server_hash text
);
insert into public.bot_ai (id) values (true) on conflict do nothing;
alter table public.bot_ai enable row level security;
revoke all on public.bot_ai from anon, authenticated;

create table if not exists public.bot_ai_jobs (
  id bigint generated always as identity primary key,
  account uuid not null references public.profiles (id) on delete cascade,
  topic_id smallint references public.post_topics (id) on delete cascade,        -- a new post
  comment_id bigint unique references public.post_comments (id) on delete cascade, -- or an answer
  created_at timestamptz not null default now(),
  -- done, skipped (the AI chose not to), blocked (the word filter said no) or failed. Empty while it's being written.
  result text,
  check (num_nonnulls(topic_id, comment_id) = 1)
);
create index if not exists bot_ai_jobs_time on public.bot_ai_jobs (created_at);
alter table public.bot_ai_jobs enable row level security;
revoke all on public.bot_ai_jobs from anon, authenticated;

create or replace function public.is_bot_account(account uuid)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = account and p.is_demo and p.username ilike '420bot%');
$$;
revoke execute on function public.is_bot_account(uuid) from public, anon, authenticated;

create or replace function public.bot_server_ok(server_token text)
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select b.server_hash = encode(sha256(convert_to(coalesce(server_token, ''), 'UTF8')), 'hex') from public.bot_ai b), false);
$$;
revoke execute on function public.bot_server_ok(text) from public, anon, authenticated;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles me where me.id = auth.uid() and me.role = 'admin');
$$;
revoke execute on function public.is_admin() from public, anon;
grant execute on function public.is_admin() to authenticated;

-- What the admin page shows. Empty for everyone else.
create or replace function public.bot_ai_status(my_hash text default null)
returns table (bot_on boolean, connected boolean, posts_per_day integer, replies_per_day integer, uses_per_month integer,
  posts_today integer, replies_today integer, uses_this_month integer, last_result text)
language sql stable security definer set search_path = '' as $$
  with d as (
    select date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York' as today,
           date_trunc('month', now() at time zone 'America/New_York') at time zone 'America/New_York' as month
  )
  select b.bot_on, b.server_hash is not null and b.server_hash is not distinct from my_hash,
    b.posts_per_day, b.replies_per_day, b.uses_per_month,
    (select count(*)::integer from public.bot_ai_jobs j, d where j.topic_id is not null and j.result = 'done' and j.created_at >= d.today),
    (select count(*)::integer from public.bot_ai_jobs j, d where j.comment_id is not null and j.result = 'done' and j.created_at >= d.today),
    (select count(*)::integer from public.bot_ai_jobs j, d where j.created_at >= d.month),
    (select j.result from public.bot_ai_jobs j where j.result is not null order by j.id desc limit 1)
  from public.bot_ai b where public.is_admin();
$$;
revoke execute on function public.bot_ai_status(text) from public, anon;
grant execute on function public.bot_ai_status(text) to authenticated;

create or replace function public.bot_ai_save(turn_on boolean, new_posts_per_day integer, new_replies_per_day integer, new_uses_per_month integer, my_hash text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Only admins can change 420Bot.'; end if;
  update public.bot_ai set
    -- Comments from before it was switched on are left alone.
    on_since = case when turn_on and not bot_on then now() else on_since end,
    bot_on = turn_on, posts_per_day = new_posts_per_day, replies_per_day = new_replies_per_day, uses_per_month = new_uses_per_month,
    server_hash = coalesce(my_hash, server_hash);
end;
$$;
revoke execute on function public.bot_ai_save(boolean, integer, integer, integer, text) from public, anon;
grant execute on function public.bot_ai_save(boolean, integer, integer, integer, text) to authenticated;

-- Hands the server the next thing to write, or null. Counts it right away, so limits hold.
create or replace function public.bot_ai_claim(server_token text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  b public.bot_ai;
  today timestamptz := date_trunc('day', now() at time zone 'America/New_York') at time zone 'America/New_York';
  month timestamptz := date_trunc('month', now() at time zone 'America/New_York') at time zone 'America/New_York';
  c record;
  t public.post_topics;
  who uuid;
  job bigint;
begin
  if not public.bot_server_ok(server_token) then return null; end if;
  select * into b from public.bot_ai for update;  -- one at a time
  if not b.bot_on or (select count(*) from public.bot_ai_jobs where created_at >= month) >= b.uses_per_month then return null; end if;

  -- 1. The oldest unanswered comment by a person on a 420Bot post. At most 3 answers per person per post,
  --    so nobody can keep it talking all day.
  if (select count(*) from public.bot_ai_jobs where comment_id is not null and created_at >= today) < b.replies_per_day then
    select pc.id, pc.post_id, pc.user_id, p.user_id as bot, p.title, p.body, pt.name as topic into c
    from public.post_comments pc
    join public.posts p on p.id = pc.post_id
    join public.post_topics pt on pt.id = p.topic_id
    where pc.created_at > greatest(b.on_since, now() - interval '2 days')
      and pc.hidden_at is null and p.hidden_at is null
      and public.is_bot_account(p.user_id) and not public.is_bot_account(pc.user_id)
      and not exists (select 1 from public.bot_ai_jobs j where j.comment_id = pc.id)
      and (select count(*) from public.bot_ai_jobs j join public.post_comments x on x.id = j.comment_id
           where x.post_id = pc.post_id and x.user_id = pc.user_id) < 3
    order by pc.created_at, pc.id limit 1;
    if found then
      insert into public.bot_ai_jobs (account, comment_id) values (c.bot, c.id) returning id into job;
      return jsonb_build_object('job', job, 'kind', 'reply', 'model', b.model,
        'account', (select username from public.profiles where id = c.bot),
        'topic', c.topic, 'title', c.title, 'body', c.body,
        -- The talk so far, without usernames.
        'comments', (select jsonb_agg(jsonb_build_object(
            'who', case when x.user_id = c.bot then 'you' when x.user_id = c.user_id then 'this member' else 'someone else' end,
            'answer_this', x.id = c.id, 'text', x.body) order by x.id)
          from (select * from public.post_comments y where y.post_id = c.post_id and y.hidden_at is null and y.id <= c.id order by y.id desc limit 12) x));
    end if;
  end if;

  -- 2. A new thought starter, spread through the day. After a hiccup it waits an hour.
  if b.posts_per_day > 0
     and not exists (select 1 from public.bot_ai_jobs j where j.topic_id is not null
       and j.created_at > now() - case when j.result in ('failed', 'blocked') then interval '1 hour' else interval '24 hours' / b.posts_per_day end)
  then
    -- The topic that's been quiet the longest, and the account that's been quiet the longest.
    select pt.* into t from public.post_topics pt
      left join public.posts p on p.topic_id = pt.id
      group by pt.id order by max(p.created_at) nulls first, pt.id limit 1;
    select pr.id into who from public.profiles pr
      where public.is_bot_account(pr.id)
      order by (select max(p.created_at) from public.posts p where p.user_id = pr.id) nulls first, pr.id limit 1;
    if t.id is null or who is null then return null; end if;
    insert into public.bot_ai_jobs (account, topic_id) values (who, t.id) returning id into job;
    return jsonb_build_object('job', job, 'kind', 'post', 'model', b.model,
      'account', (select username from public.profiles where id = who), 'topic', t.name, 'detail', t.detail,
      'recent', (select coalesce(jsonb_agg(x.title), '[]'::jsonb) from
        (select p.title from public.posts p where public.is_bot_account(p.user_id) and p.topic_id = t.id order by p.created_at desc limit 20) x));
  end if;
  return null;
end;
$$;
revoke execute on function public.bot_ai_claim(text) from public;
grant execute on function public.bot_ai_claim(text) to anon, authenticated;

-- Puts up what the AI wrote, as 420Bot. No words means it skipped or failed. Returns what happened.
create or replace function public.bot_ai_finish(server_token text, job bigint, outcome text, new_title text default null, new_body text default null)
returns text language plpgsql security definer set search_path = '' as $$
declare
  j public.bot_ai_jobs;
  words text := nullif(btrim(coalesce(new_body, '')), '');
  heading text := btrim(coalesce(new_title, ''));
  said text := case when outcome in ('skipped', 'failed') then outcome else 'failed' end;
begin
  if not public.bot_server_ok(server_token) then return null; end if;
  select * into j from public.bot_ai_jobs x where x.id = job and x.result is null for update;
  if not found then return null; end if;
  if outcome = 'done' and words is not null then
    if public.post_text_problem(concat_ws(' . ', heading, words)) is not null then
      said := 'blocked';
    elsif j.comment_id is not null and char_length(words) <= 1000 then
      insert into public.post_comments (post_id, user_id, body)
        select p.id, j.account, words from public.post_comments c join public.posts p on p.id = c.post_id
        where c.id = j.comment_id and c.hidden_at is null and p.hidden_at is null;
      said := case when found then 'done' else 'skipped' end;
    elsif j.topic_id is not null and char_length(words) <= 1000 and char_length(heading) between 3 and 100 then
      insert into public.posts (user_id, topic_id, title, body) values (j.account, j.topic_id, heading, words);
      said := 'done';
    end if;
  end if;
  update public.bot_ai_jobs set result = said where id = j.id;
  return said;
end;
$$;
revoke execute on function public.bot_ai_finish(text, bigint, text, text, text) from public;
grant execute on function public.bot_ai_finish(text, bigint, text, text, text) to anon, authenticated;
