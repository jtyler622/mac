-- Sign in with Google. Google doesn't share a birthday or pick a username, so a Google sign-up
-- creates the account without a profile. The person then finishes on /welcome (name, username,
-- birthday). The profile's 21+ rule still decides whether they get in.

create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Email sign-ups send username, display name and birthday; Google sign-ups don't (yet).
  if new.raw_user_meta_data ->> 'birthday' is null or new.raw_user_meta_data ->> 'username' is null then
    return new;
  end if;
  insert into public.profiles (id, username, display_name, birthday)
  values (
    new.id,
    new.raw_user_meta_data ->> 'username',
    new.raw_user_meta_data ->> 'display_name',
    (new.raw_user_meta_data ->> 'birthday')::date
  );
  return new;
end;
$$;

-- /welcome: create the profile for a signed-in account that doesn't have one yet.
-- Returns 'ok', 'taken' (username), 'under_21' or 'exists'.
create or replace function public.finish_sign_up(name text, handle text, born date)
returns text
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.profiles p where p.id = me) then return 'exists'; end if;
  if born is null or born > (current_date - interval '21 years')::date then return 'under_21'; end if;
  if handle !~ '^[A-Za-z0-9_.]{3,24}$' or char_length(trim(name)) not between 1 and 60 then
    raise exception 'bad name or username';
  end if;
  if exists (select 1 from public.profiles p where lower(p.username) = lower(handle)) then return 'taken'; end if;
  insert into public.profiles (id, username, display_name, birthday) values (me, handle, trim(name), born);
  return 'ok';
exception when unique_violation then
  return 'taken';
end $$;

-- Someone under 21 who signed up with Google: remove the half-made account (never one with a profile).
create or replace function public.delete_unfinished_account()
returns void
language plpgsql security definer set search_path = '' as $$
declare
  me uuid := auth.uid();
begin
  if me is null or exists (select 1 from public.profiles p where p.id = me) then return; end if;
  delete from auth.users u where u.id = me;
end $$;

revoke all on function public.finish_sign_up(text, text, date) from public, anon;
revoke all on function public.delete_unfinished_account() from public, anon;
grant execute on function public.finish_sign_up(text, text, date) to authenticated;
grant execute on function public.delete_unfinished_account() to authenticated;

-- Visitors can browse the Terpene Library before making an account (JT, 2026-12-17).
-- Without a sign-in, the "you" parts (in_my_profile, my_logs, logged, on_try_list) come back empty.
grant execute on function public.terpene_library() to anon;
grant execute on function public.strains_high_in(text, integer) to anon;

-- Visitors can browse the Feed too, with usernames shown (JT's choice, 2026-12-17).
-- Signed out, "mine" and "friends" are empty, so Suggested is simply the community's recent logs.
create or replace function public.feed_suggested(page_offset integer default 0, page_size integer default 20)
returns table (card public.log_cards, matching_terpenes text[])
language sql stable security definer set search_path = '' as $$
  with mine as (select unnest(public.my_terpene_ids()) as id),
  friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
    from public.friendships f
    where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
  ),
  cards as (
    select c, array(select t.name from public.terpenes t where t.id = any(c.terpene_ids) and t.id in (select id from mine) order by t.id) as m
    from public.log_cards c
    where c.user_id is distinct from auth.uid() and c.user_id not in (select id from friends) and c.logged_on >= current_date - 13
  )
  select c, m from cards
  order by cardinality(m) desc, ((c).notes is not null) desc, (c).logged_on desc, (c).log_id desc
  offset greatest(0, coalesce(page_offset, 0))
  limit greatest(1, least(coalesce(page_size, 20), 50));
$$;
-- These read journal entries, which visitors can't read directly, so they run as the owner.
alter function public.strain_of_the_week() security definer;
alter function public.strain_notes(bigint, integer) security definer;
grant execute on function public.feed_suggested(integer, integer) to anon;
grant execute on function public.strain_of_the_week() to anon;
grant execute on function public.strain_notes(bigint, integer) to anon;
