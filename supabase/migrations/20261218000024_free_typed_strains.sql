-- Free-typed strain names save automatically; only slurs and hate speech are refused.
-- (Bug from a real user: "+ Add “Gal Pal” as a new strain" failed with no reason shown.)

-- Words that can't appear in a strain name. Add more in the Supabase Table Editor.
-- Short words only match as a whole word; longer ones also match hidden inside run-together text.
-- Kept off on purpose because real strains use them: cracker (Cracker Jack), negro, gypsy, pakis (Pakistan).
create table if not exists public.blocked_words (
  word text primary key check (word = lower(word) and word ~ '^[a-z]+$')
);
alter table public.blocked_words enable row level security;
-- No policies: only the checker below (and the SQL editor) reads it.

insert into public.blocked_words (word) values
  ('nigger'), ('niggers'), ('nigga'), ('niggas'), ('coon'),
  ('darkie'), ('jigaboo'), ('porchmonkey'), ('junglebunny'), ('sambo'), ('pickaninny'),
  ('chink'), ('chinks'), ('gook'), ('gooks'), ('zipperhead'), ('slanteye'),
  ('spic'), ('spics'), ('spick'), ('wetback'), ('wetbacks'), ('beaner'), ('beaners'),
  ('kike'), ('kikes'), ('yid'), ('heeb'), ('hymie'),
  ('raghead'), ('ragheads'), ('towelhead'), ('towelheads'), ('sandnigger'), ('cameljockey'),
  ('paki'), ('wog'), ('wogs'), ('injun'), ('redskin'), ('redskins'), ('squaw'), ('honky'),
  ('faggot'), ('faggots'), ('fag'), ('fags'), ('dyke'), ('dykes'), ('tranny'), ('trannies'), ('shemale'),
  ('retard'), ('retards'), ('retarded'), ('spaz'), ('spastic'),
  ('nazi'), ('nazis'), ('hitler'), ('kkk'), ('siegheil'), ('heilhitler'), ('whitepower'), ('fourteenwords'),
  ('rape')
on conflict do nothing;

-- True when the text has a blocked word, after undoing common disguises
-- (n1gg3r, n.i.g.g.e.r, "white power").
create or replace function public.name_is_blocked(name text)
returns boolean
language sql stable security definer set search_path = '' as $$
  with plain as (
    select regexp_replace(
             translate(lower(coalesce(name, '')), '0134578@$!|', 'oieastbasii'),
             '[^a-z]+', ' ', 'g') as words
  ),
  squashed as (select replace(words, ' ', '') as s from plain)
  select exists (
    select 1 from public.blocked_words b, plain, squashed
    where b.word = any(string_to_array(btrim(plain.words), ' '))
       or (char_length(b.word) >= 5 and position(b.word in squashed.s) > 0)
  );
$$;
revoke execute on function public.name_is_blocked(text) from public, anon;
grant execute on function public.name_is_blocked(text) to authenticated;

-- Adds a strain name (or finds it if it already exists, any capitalization).
create or replace function public.add_strain(strain_name text) returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  clean text := regexp_replace(btrim(coalesce(strain_name, '')), '\s+', ' ', 'g');
  found_id bigint;
begin
  if auth.uid() is null then
    raise exception 'Not signed in';
  end if;
  if char_length(clean) not between 2 and 60 then
    raise exception 'Strain names are 2 to 60 characters';
  end if;
  select s.id into found_id from public.strains s where lower(s.name) = lower(clean);
  if found_id is not null then
    return found_id;
  end if;
  if public.name_is_blocked(clean) then
    raise exception 'That strain name is not allowed';
  end if;
  -- added_by only when the profile exists, so a half-finished account can't make this fail.
  insert into public.strains (name, added_by)
  values (clean, (select p.id from public.profiles p where p.id = auth.uid()))
  on conflict ((lower(name))) do nothing
  returning id into found_id;
  if found_id is null then
    select s.id into found_id from public.strains s where lower(s.name) = lower(clean);
  end if;
  return found_id;
end;
$$;
revoke execute on function public.add_strain(text) from public, anon;
grant execute on function public.add_strain(text) to authenticated;
