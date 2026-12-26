"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { POSTS_PER_PAGE, type Post, type PostFilter } from "@/lib/posts";
import PostCard from "./PostCard";

/** The board of post cards, with a button for older ones. */
export default function PostGrid({ initial, filter, signedIn }: { initial: Post[]; filter: PostFilter; signedIn: boolean }) {
  const [posts, setPosts] = useState(initial);
  const [done, setDone] = useState(initial.length < POSTS_PER_PAGE);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  async function more() {
    setLoading(true);
    setFailed(false);
    const { data, error } = await createClient().rpc("posts_page", {
      topic_slug: filter.topic, about_name: filter.about, sort_by: filter.sort, show: filter.show, search: filter.search, page_offset: posts.length, page_size: POSTS_PER_PAGE,
    });
    setLoading(false);
    if (error) return setFailed(true);
    const next = (data ?? []) as Post[];
    setPosts((p) => {
      const seen = new Set(p.map((x) => x.id));
      return [...p, ...next.filter((x) => !seen.has(x.id))];
    });
    if (next.length < POSTS_PER_PAGE) setDone(true);
  }

  return (
    <>
      <ul className="post-grid">
        {posts.map((p) => <li key={p.id}><PostCard post={p} signedIn={signedIn} /></li>)}
      </ul>
      {!done ? (
        <button type="button" className="button-ghost post-more" onClick={more} disabled={loading}>{loading ? "Loading…" : "Show more posts"}</button>
      ) : null}
      {failed ? <p className="form-error" role="alert">We couldn&apos;t load more posts. Try again.</p> : null}
    </>
  );
}
