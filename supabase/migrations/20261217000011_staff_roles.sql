-- Admins and moderators (like JT's account). Set in the Supabase SQL editor:
--   update public.profiles set role = 'admin' where lower(username) = lower('your_username');
-- People can't change their own role (or the demo flag) from the app.

alter table public.profiles add column role text not null default 'member'
  check (role in ('member', 'moderator', 'admin'));
grant select (role, is_demo) on public.profiles to authenticated;

create function public.guard_profile_staff_fields() returns trigger
language plpgsql set search_path = '' as $$
begin
  if current_user in ('anon', 'authenticated')
     and (new.role is distinct from (case when tg_op = 'UPDATE' then old.role else 'member' end)
          or new.is_demo is distinct from (case when tg_op = 'UPDATE' then old.is_demo else false end)) then
    raise exception 'Only the Let''s Sesh team can change roles';
  end if;
  return new;
end;
$$;
create trigger profiles_guard_staff_fields
  before insert or update on public.profiles
  for each row execute function public.guard_profile_staff_fields();

create function public.is_staff(profile_id uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles p where p.id = profile_id and p.role in ('admin', 'moderator'));
$$;
grant execute on function public.is_staff(uuid) to authenticated;

-- Admins and moderators may give Joint Points to their own logs too.
drop policy "Users give Joint Points as themselves" on public.joint_points;
create policy "Users give Joint Points as themselves" on public.joint_points
  for insert to authenticated
  with check (
    (select auth.uid()) = giver_id
    and (
      not exists (select 1 from public.strain_logs l where l.id = log_id and l.user_id = giver_id)
      or public.is_staff(giver_id)
    )
  );
