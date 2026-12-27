import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import SideDrawer from "@/components/SideDrawer";
import { createClient } from "@/lib/supabase/server";
import { POSTS_PER_PAGE, postsHref, type Post, type PostFilter, type PostTopic } from "@/lib/posts";
import FollowButton from "./FollowButton";
import BotNudge from "./BotNudge";
import PostGrid from "./PostGrid";
import "./posts.css";

export const metadata: Metadata = { title: "Posts | Let's Sesh" };

export default function PostsPage({ searchParams }: PageProps<"/posts">) {
  return (
    <>
      <SiteHeader />
      <main className="page posts-page">
        <Suspense fallback={<p className="muted">Loading posts…</p>}>
          <Board searchParams={searchParams} />
        </Suspense>
        <BotNudge />
      </main>
    </>
  );
}

function TopicLink({ href, name, detail, posts, here }: { href: string; name: string; detail?: string | null; posts?: number; here: boolean }) {
  return (
    <Link href={href} aria-current={here ? "page" : undefined}>
      <span>{name}{detail ? <small>{detail}</small> : null}</span>
      {posts ? <span className="topic-count">{posts}<span className="sr-only"> posts</span></span> : null}
    </Link>
  );
}

async function Board({ searchParams }: { searchParams: PageProps<"/posts">["searchParams"] }) {
  const supabase = await createClient();
  const params = await searchParams;
  const pick = (v: string | string[] | undefined) => ((Array.isArray(v) ? v[0] : v) ?? "").trim() || null;
  const topicSlug = pick(params.topic);
  const view = pick(params.view);
  const filter: PostFilter = {
    topic: topicSlug,
    about: topicSlug ? pick(params.about) : null,
    sort: pick(params.sort) === "popular" ? "popular" : "new",
    show: topicSlug || (view !== "mine" && view !== "saved") ? "all" : view,
    search: pick(params.q)?.slice(0, 100) ?? null,
  };

  const [{ data: auth }, { data: topicData }, { data: postData, error }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.rpc("post_topic_list"),
    supabase.rpc("posts_page", { topic_slug: filter.topic, about_name: filter.about, sort_by: filter.sort, show: filter.show, search: filter.search, page_offset: 0, page_size: POSTS_PER_PAGE }),
  ]);
  const signedIn = Boolean(auth?.claims);
  const topics = (topicData ?? []) as PostTopic[];
  const posts = (postData ?? []) as Post[];
  const here = topics.find((t) => t.slug === filter.topic) ?? null;
  // The open topic shows its sub-topics (for Brands and Dispo's, the names people have posted about).
  const [{ data: aboutData }, { data: staff }, { data: admin }] = await Promise.all([
    here ? supabase.rpc("post_abouts", { topic_slug: here.slug }) : Promise.resolve({ data: [] }),
    signedIn ? supabase.rpc("is_staff") : Promise.resolve({ data: false }),
    signedIn ? supabase.rpc("is_admin") : Promise.resolve({ data: false }),
  ]);
  const abouts = (aboutData ?? []) as { name: string; posts: number }[];
  for (const name of here?.subtopics ?? []) {
    if (!abouts.some((a) => a.name.toLowerCase() === name.toLowerCase())) abouts.push({ name, posts: 0 });
  }
  const yours = topics.filter((t) => t.following.length > 0);
  const { show, search } = filter;
  const sort = filter.sort;
  const newHref = here ? `/posts/new?${new URLSearchParams({ topic: here.slug, ...(filter.about ? { about: filter.about } : {}) })}` : "/posts/new";

  const emptyWords = search ? `Nothing found for "${search}".`
    : show === "saved" ? "You haven't saved any posts yet."
    : show === "mine" ? (yours.length ? "No posts yet in the topics you follow." : "Open a topic you like and tap Follow. Its posts will show up here.")
    : here ? `Nobody has posted about ${filter.about ?? here.name} yet.` : "No posts yet.";
  const isAbout = (name: string) => filter.about?.toLowerCase() === name.toLowerCase();
  // Opening a topic that has sub-topics turns the bar into that topic's list, like the wireframe.
  const inside = here && abouts.length > 0 ? here : null;

  return (
    <div className="posts-layout">
      <SideDrawer title={inside ? inside.name : "Topics"} tabLabel="Topics" storageKey="posts-topics" defaultOpen>
        {inside ? (
          <ul className="topic-list">
            <li><Link href={postsHref({ sort })} className="topic-up">‹ All topics</Link></li>
            <li><TopicLink href={postsHref({ topic: inside.slug, sort })} name={`Everything in ${inside.name}`} posts={inside.posts} here={!filter.about} /></li>
            {abouts.map((a) => (
              <li key={a.name}><TopicLink href={postsHref({ topic: inside.slug, about: a.name, sort })} name={a.name} posts={a.posts} here={isAbout(a.name)} /></li>
            ))}
          </ul>
        ) : (
          <>
            <ul className="topic-list">
              <li><TopicLink href={postsHref({ sort })} name="All topics" here={!filter.topic && show === "all"} /></li>
              {signedIn ? (
                <>
                  <li><TopicLink href={postsHref({ sort, show: "mine" })} name="My feed" here={show === "mine"} /></li>
                  <li><TopicLink href={postsHref({ sort, show: "saved" })} name="Saved posts" here={show === "saved"} /></li>
                </>
              ) : null}
            </ul>
            {yours.length > 0 ? (
              <>
                <h3 className="topic-group">Your Topics</h3>
                <ul className="topic-list">
                  {yours.flatMap((t) => t.following.map((f) => {
                    const name = t.subtopics.find((x) => x.toLowerCase() === f) ?? f;
                    return (
                      <li key={`${t.id}-${f}`}>
                        <TopicLink href={postsHref({ topic: t.slug, about: f ? name : null, sort })} name={f ? name : t.name} detail={f ? t.name : null} here={false} />
                      </li>
                    );
                  }))}
                </ul>
                <h3 className="topic-group">Every topic</h3>
              </>
            ) : null}
            <ul className="topic-list">
              {topics.map((t) => (
                <li key={t.id}><TopicLink href={postsHref({ topic: t.slug, sort })} name={t.name} detail={t.detail} posts={t.posts} here={here?.id === t.id} /></li>
              ))}
            </ul>
          </>
        )}
      </SideDrawer>

      <section className="posts-main" aria-labelledby="posts-heading">
        <div className="posts-head">
          <h1 id="posts-heading">{here ? here.name : { all: "Posts", mine: "My feed", saved: "Saved posts" }[show]}{filter.about ? <span className="posts-heading-about"> · {filter.about}</span> : null}</h1>
          <div className="posts-head-actions">
            {here ? <FollowButton key={`${here.id}-${filter.about}`} topicId={here.id} name={filter.about ?? here.name} slug={here.slug} about={filter.about} following={here.following.includes((filter.about ?? "").toLowerCase())} signedIn={signedIn} /> : null}
            <Link href={newHref} className="button-primary">+ New post</Link>
          </div>
        </div>
        <form action="/posts" className="posts-search" role="search">
          {filter.topic ? <input type="hidden" name="topic" value={filter.topic} /> : null}
          {filter.about ? <input type="hidden" name="about" value={filter.about} /> : null}
          {show !== "all" ? <input type="hidden" name="view" value={show} /> : null}
          <input type="search" name="q" defaultValue={search ?? ""} key={search} maxLength={100} aria-label={`Search ${here?.name ?? "posts"}`} placeholder={`Search ${here?.name ?? "posts"}`} />
          <button type="submit" className="button-ghost">Search</button>
        </form>
        <nav className="posts-sort" aria-label="Sort posts">
          <Link href={postsHref({ ...filter, sort: "new" })} className={`chip${sort === "new" ? " selected" : ""}`} aria-current={sort === "new" ? "true" : undefined}>Newest</Link>
          <Link href={postsHref({ ...filter, sort: "popular" })} className={`chip${sort === "popular" ? " selected" : ""}`} aria-current={sort === "popular" ? "true" : undefined}>Popular</Link>
          {staff === true ? <Link href="/posts/reports" className="posts-mod-link">Reported posts</Link> : null}
          {admin === true ? <Link href="/posts/420bot" className="posts-mod-link">420Bot</Link> : null}
        </nav>
        {error ? (
          <p className="card posts-empty" role="alert">Posts couldn&apos;t load right now. Please try again in a little while.</p>
        ) : posts.length === 0 ? (
          <div className="card posts-empty">
            <p>{emptyWords}</p>
            {show !== "all" || search ? <Link href="/posts" className="button-ghost">See all posts</Link> : <Link href={newHref} className="button-ghost">Be the first</Link>}
          </div>
        ) : (
          <PostGrid key={`${show}|${search}|${filter.topic}|${filter.about}|${sort}`} initial={posts} filter={filter} signedIn={signedIn} />
        )}
      </section>
    </div>
  );
}
