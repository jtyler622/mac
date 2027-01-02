-- A buddy's Joint Points look like any other to everyone except the member whose buddy gave them (JT, 2027-01-01).
-- Needs supabase-m24-dougy-likes-more.sql first. Safe to run twice. Run it again after m23 or m24 if either is ever re-run.
--
-- The points themselves don't change, and every count stays the same. Only who can tell that one came from a buddy does:
-- the member he was with when he gave it. The person who got it sees an ordinary Joint Point, with no name on it.

drop policy if exists "Members see Dougy's likes and their own surprises" on public.buddy_gifts;
drop policy if exists "Members see what their own buddy gave" on public.buddy_gifts;
create policy "Members see what their own buddy gave" on public.buddy_gifts
  for select to authenticated using (with_user = (select auth.uid()));

-- The whole count for a log. A member can't see other buddies' points any more, so the cards can't add them up themselves.
create or replace function public.log_points(log bigint)
returns integer
language sql stable security definer set search_path = '' as $$
  select ((select count(*) from public.joint_points jp where jp.log_id = log)
    + (select count(*) from public.buddy_gifts g where g.log_id = log))::integer;
$$;
revoke execute on function public.log_points(bigint) from public, anon;
grant execute on function public.log_points(bigint) to authenticated;

-- Whether the buddy of the person looking gave this log a point.
create or replace function public.my_buddy_liked(log bigint)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.buddy_gifts g where g.log_id = log and g.with_user = auth.uid());
$$;
revoke execute on function public.my_buddy_liked(bigint) from public, anon;
grant execute on function public.my_buddy_liked(bigint) to authenticated;

-- Same feed cards and Posts page as before, apart from those two things.
create or replace view public.log_cards with (security_invoker = true) as
select
  l.id as log_id,
  l.user_id,
  p.username,
  p.display_name,
  a.image_path as avatar_path,
  s.id as strain_id,
  s.name as strain_name,
  l.logged_on,
  l.created_at,
  l.type,
  l.brand,
  l.dispensary_name,
  l.dispensary_city,
  l.dispensary_state,
  l.hearts,
  l.notes,
  l.smells,
  coalesce((select array_agg(lt.terpene_id::integer order by lt.terpene_id) from public.log_tags lt
            where lt.log_id = l.id and lt.kind = 'terpene'), '{}') as terpene_ids,
  coalesce((select array_agg(t.name order by t.id) from public.log_tags lt join public.terpenes t on t.id = lt.terpene_id
            where lt.log_id = l.id and lt.kind = 'terpene'), '{}') as terpenes,
  coalesce((select array_agg(e.name order by e.id) from public.log_tags lt join public.effects e on e.id = lt.effect_id
            where lt.log_id = l.id and lt.kind = 'effect'), '{}') as effects,
  coalesce((select array_agg(x.name order by x.id) from public.log_tags lt join public.activities x on x.id = lt.activity_id
            where lt.log_id = l.id and lt.kind = 'activity'), '{}') as activities,
  public.log_points(l.id) as joint_points,
  exists (select 1 from public.joint_points jp where jp.log_id = l.id and jp.giver_id = (select auth.uid())) as given_by_me,
  coalesce((select jsonb_agg(jsonb_build_object('name', t.name, 'color', t.color, 'percent', lt.percent)
                             order by lt.percent desc nulls last, lt.id)
            from public.log_tags lt join public.terpenes t on t.id = lt.terpene_id
            where lt.log_id = l.id and lt.kind = 'terpene'), '[]'::jsonb) as terpene_details,
  l.logged_when,
  public.high_level_of(l.user_id) as high_level,
  public.my_buddy_liked(l.id) as dougy
from public.strain_logs l
join public.profiles p on p.id = l.user_id
join public.strains s on s.id = l.strain_id
left join public.avatars a on a.id = p.avatar_id;
grant select on public.log_cards to authenticated;

create or replace function public.posts_page(
  topic_slug text default null, about_name text default null, sort_by text default 'new',
  only_post bigint default null, show text default 'all', search text default null, page_offset integer default 0, page_size integer default 18
) returns table (
  id bigint, title text, body text, topic text, topic_slug_out text, about text, about_place text,
  media_kind text, media_path text, poster_path text, alt_text text, created_at timestamptz,
  username text, avatar_path text, likes integer, dislikes integer, comments integer, my_vote smallint, mine boolean, saved boolean, hidden boolean, dougy boolean
)
language sql stable security definer set search_path = '' as $$
  with cards as (
    select p.*, t.name as topic_name, t.slug,
      ((select count(*) from public.post_votes v where v.post_id = p.id and v.vote = 1)
        + (select count(*) from public.buddy_gifts g where g.post_id = p.id))::integer as up,
      (select count(*)::integer from public.post_votes v where v.post_id = p.id and v.vote = -1) as down,
      (select count(*)::integer from public.post_comments c where c.post_id = p.id and c.hidden_at is null) as talk
    from public.posts p join public.post_topics t on t.id = p.topic_id
    where (topic_slug is null or t.slug = topic_slug)
      and (about_name is null or lower(p.about) = lower(about_name))
      and (only_post is null or p.id = only_post)
      and (show is distinct from 'mine'
           or exists (select 1 from public.topic_follows f where f.topic_id = p.topic_id and f.user_id = auth.uid()
                      and f.about in ('', lower(p.about))))
      and (show is distinct from 'saved'
           or exists (select 1 from public.post_saves x where x.post_id = p.id and x.user_id = auth.uid()))
      -- Search: every word has to show up somewhere in the post.
      and not exists (
        select 1 from unnest(string_to_array(btrim(regexp_replace(left(lower(coalesce(search, '')), 100), '\s+', ' ', 'g')), ' ')) w
        where w <> '' and position(w in lower(concat_ws(' ', p.title, p.body, p.about, p.about_place, t.name))) = 0)
      -- A hidden post is only seen by its writer and staff, on its own page.
      and (p.hidden_at is null or (only_post is not null and (p.user_id = auth.uid() or public.is_staff())))
  )
  select c.id, c.title,
    -- Cards only show the first lines; the post's own page gets everything.
    case when only_post is null then left(c.body, 400) else c.body end,
    c.topic_name, c.slug, c.about, c.about_place,
    c.media_kind, c.media_path, c.poster_path, c.alt_text, c.created_at,
    pr.username, a.image_path, c.up, c.down, c.talk,
    coalesce((select v.vote from public.post_votes v where v.post_id = c.id and v.user_id = auth.uid()), 0)::smallint,
    c.user_id is not distinct from auth.uid(),
    exists (select 1 from public.post_saves x where x.post_id = c.id and x.user_id = auth.uid()), c.hidden_at is not null,
    exists (select 1 from public.buddy_gifts g where g.post_id = c.id and g.with_user = auth.uid())
  from cards c
  join public.profiles pr on pr.id = c.user_id
  left join public.avatars a on a.id = pr.avatar_id
  order by
    -- Popular: likes and comments, fading as a post gets older.
    case when sort_by = 'popular'
      then (c.up - c.down + 2 * c.talk + 1) / power(extract(epoch from now() - c.created_at) / 86400.0 + 2, 1.2) end desc nulls last,
    c.created_at desc, c.id desc
  offset greatest(0, coalesce(page_offset, 0))
  limit greatest(1, least(coalesce(page_size, 18), 50));
$$;
revoke execute on function public.posts_page(text, text, text, bigint, text, text, integer, integer) from public;
grant execute on function public.posts_page(text, text, text, bigint, text, text, integer, integer) to anon, authenticated;

notify pgrst, 'reload schema';
