-- "How do you feel?" comes 5 minutes after Smoked or Smoking (was 20). Edibles stay at 30. (JT, 2027-01-02)
-- Needs 20261230000150_quick_log.sql first. Safe to run twice. Check-ins already waiting keep their time.
create or replace function public.start_check_in(log bigint, how text)
returns timestamptz
language plpgsql security definer set search_path = '' as $$
declare
  due timestamptz := now() + case when how = 'edible' then interval '30 minutes' else interval '5 minutes' end;
begin
  if not exists (select 1 from public.strain_logs l where l.id = log and l.user_id = auth.uid()) then
    raise exception 'Entry not found';
  end if;
  insert into public.check_ins (log_id, user_id, method, ask_at) values (log, auth.uid(), how, due)
  on conflict (log_id) do nothing;
  return due;
end $$;
revoke execute on function public.start_check_in(bigint, text) from public, anon, authenticated;
grant execute on function public.start_check_in(bigint, text) to authenticated;

notify pgrst, 'reload schema';
