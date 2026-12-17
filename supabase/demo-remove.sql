-- Removes every demo person and everything they logged. Run before launch.
delete from auth.users where id in (select id from public.profiles where is_demo);
delete from public.profiles where is_demo;
