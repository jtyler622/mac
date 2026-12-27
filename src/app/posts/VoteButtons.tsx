"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import JointIcon from "@/components/JointIcon";
import { createClient } from "@/lib/supabase/client";
import { postError, type Post } from "@/lib/posts";

/** A joint (gives a Joint Point) and a thumbs down, with their counts. Tapping the one you picked takes it back. */
export default function VoteButtons({ post, signedIn }: { post: Post; signedIn: boolean }) {
  const [vote, setVote] = useState(post.my_vote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const router = useRouter();
  const likes = post.likes - (post.my_vote === 1 ? 1 : 0) + (vote === 1 ? 1 : 0);
  const dislikes = post.dislikes - (post.my_vote === -1 ? 1 : 0) + (vote === -1 ? 1 : 0);

  if (post.mine) {
    return (
      <span className="post-vote own">
        <JointIcon /> {likes}<span className="sr-only"> Joint Points,</span> <span aria-hidden="true">👎</span> {dislikes}<span className="sr-only"> dislikes</span>
      </span>
    );
  }

  async function press(which: 1 | -1) {
    if (!signedIn) return router.push(`/sign-up?next=${encodeURIComponent(`/posts/${post.id}`)}`);
    const before = vote;
    const next = vote === which ? 0 : which;
    setVote(next);
    setBusy(true);
    setError("");
    const { error: e } = await createClient().rpc("vote_post", { post: post.id, my_vote: next });
    if (e) {
      setVote(before);
      setError(postError(e.message, "That didn't save. Try again."));
    }
    setBusy(false);
  }

  return (
    <>
      <button type="button" className="post-vote" aria-pressed={vote === 1} title={vote === 1 ? "Take back your Joint Point" : "Give a Joint Point"} disabled={busy} onClick={() => press(1)}>
        <JointIcon lit={vote === 1} /> <span className="sr-only">Give a Joint Point, </span><span className="post-count">{likes}</span>
      </button>
      <button type="button" className="post-vote" aria-pressed={vote === -1} disabled={busy} onClick={() => press(-1)}>
        <span aria-hidden="true">👎</span> <span className="sr-only">Dislike, </span><span className="post-count">{dislikes}</span>
      </button>
      {error ? <span className="form-error post-vote-error" role="alert">{error}</span> : null}
    </>
  );
}
