-- The 420Bot accounts become six accounts run by the Let's Sesh team (JT, 2026-12-27).
-- The AI that wrote as 420Bot is removed: only an admin posts from these accounts, with "Post as" on New post.
-- Run after supabase-m13-ai-420bot.sql. Safe to run twice. supabase/team-posts.sql renames the accounts.

create or replace function public.bot_accounts()
returns table (id uuid, username text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username::text from public.profiles p
  -- is_demo too, so a real member with one of these names could never be posted as.
  where p.is_demo and p.username in ('tratra', 'bucky', 'jake_the_snake', 'SmokinSid', 'eagleGolfer', 'CoolGuy')
    and exists (select 1 from public.profiles me where me.id = auth.uid() and me.role = 'admin')
  order by lower(p.username);
$$;
revoke execute on function public.bot_accounts() from public, anon;
grant execute on function public.bot_accounts() to authenticated;

-- Same as before, with the new wording. Team accounts still can't name a real brand or shop:
-- reviews that look like they come from customers can break consumer protection rules.
create or replace function public.create_bot_post(
  as_account uuid,
  topic smallint, post_title text, post_body text default null,
  about_name text default null, about_where text default null,
  kind text default null, path text default null, poster text default null, alt text default null
) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  new_id bigint;
begin
  if not exists (select 1 from public.bot_accounts() s where s.id = as_account) then
    raise exception 'Only admins can post as a team account.';
  end if;
  if nullif(btrim(coalesce(about_name, '')), '') is not null
     and exists (select 1 from public.post_topics t where t.id = topic and t.kind <> 'topic') then
    raise exception 'Team accounts can''t name a real brand or dispensary. Leave that box empty, or post as yourself.';
  end if;
  new_id := public.create_post(topic, post_title, post_body, about_name, about_where, kind, path, poster, alt);
  update public.posts set user_id = as_account where id = new_id;
  return new_id;
end;
$$;
revoke execute on function public.create_bot_post(uuid, smallint, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_bot_post(uuid, smallint, text, text, text, text, text, text, text, text) to authenticated;

-- The AI writer: its functions, settings and job list. No posts or comments are touched here.
drop function if exists public.bot_ai_claim(text);
drop function if exists public.bot_ai_finish(text, bigint, text, text, text);
drop function if exists public.bot_ai_status(text);
drop function if exists public.bot_ai_save(boolean, integer, integer, integer, text);
drop function if exists public.bot_server_ok(text);
drop function if exists public.is_bot_account(uuid);
drop table if exists public.bot_ai_jobs;
drop table if exists public.bot_ai;

notify pgrst, 'reload schema';
