-- Admins can post as a 420Bot account (JT, 2026-12-26: "faux accounts that we can have run posts").
-- Run after supabase-m9-posts.sql. Safe to run twice. The accounts come from supabase/420bot-posts.sql.

-- The 420Bot accounts an admin can post as. Empty for everyone else.
create or replace function public.bot_accounts()
returns table (id uuid, username text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.username::text from public.profiles p
  where p.is_demo and p.username ilike '420bot%'
    and exists (select 1 from public.profiles me where me.id = auth.uid() and me.role = 'admin')
  order by p.username;
$$;
revoke execute on function public.bot_accounts() from public, anon;
grant execute on function public.bot_accounts() to authenticated;

-- Same rules as create_post, then the post is handed to the 420Bot account in the same step,
-- so it never shows under the admin's own name. 420Bot accounts can't name a real brand or shop:
-- made-up reviews that look real can break consumer protection rules.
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
    raise exception 'Only admins can post as a 420Bot account.';
  end if;
  if nullif(btrim(coalesce(about_name, '')), '') is not null
     and exists (select 1 from public.post_topics t where t.id = topic and t.kind <> 'topic') then
    raise exception '420Bot accounts can''t name a real brand or dispensary. Leave that box empty, or post as yourself.';
  end if;
  new_id := public.create_post(topic, post_title, post_body, about_name, about_where, kind, path, poster, alt);
  update public.posts set user_id = as_account where id = new_id;
  return new_id;
end;
$$;
revoke execute on function public.create_bot_post(uuid, smallint, text, text, text, text, text, text, text, text) from public, anon;
grant execute on function public.create_bot_post(uuid, smallint, text, text, text, text, text, text, text, text) to authenticated;

notify pgrst, 'reload schema';
