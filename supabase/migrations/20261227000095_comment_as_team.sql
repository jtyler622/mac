-- Admins can comment as one of the Let's Sesh team accounts, the same way they can post as one (JT, 2026-12-27).
-- Run after supabase-m14-team-accounts.sql. Safe to run twice.

-- Same rules as add_post_comment, then the comment is handed to the team account in the same step,
-- so it never shows under the admin's own name.
create or replace function public.create_team_comment(as_account uuid, post bigint, comment text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  new_id bigint;
begin
  if not exists (select 1 from public.bot_accounts() s where s.id = as_account) then
    raise exception 'Only admins can comment as a team account.';
  end if;
  new_id := public.add_post_comment(post, comment);
  update public.post_comments set user_id = as_account where id = new_id;
  return new_id;
end;
$$;
revoke execute on function public.create_team_comment(uuid, bigint, text) from public, anon;
grant execute on function public.create_team_comment(uuid, bigint, text) to authenticated;

notify pgrst, 'reload schema';
