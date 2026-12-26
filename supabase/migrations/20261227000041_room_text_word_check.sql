-- Sesh Rooms: check room titles and comments for slurs word by word (text_has_slur, from the Posts
-- migration), instead of name_is_blocked, which joins every word together and so refused ordinary
-- sentences like "Let's pick a strain". Run AFTER supabase-m9-posts.sql.
create or replace function public.room_text_problem(body text)
returns text
language sql stable security definer set search_path = '' as $$
  select case
    when public.text_has_slur(body) then 'That has words that aren''t allowed on Let''s Sesh.'
    when public.is_sale_talk(body) then 'Buying and selling isn''t allowed in Sesh Rooms (no prices, payment apps or "plugs").'
  end;
$$;
revoke execute on function public.room_text_problem(text) from public, anon;
grant execute on function public.room_text_problem(text) to authenticated;
