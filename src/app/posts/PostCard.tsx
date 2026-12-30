import Link from "next/link";
import { isTeam, mediaUrl, postsHref, timeAgo, type Post } from "@/lib/posts";
import { SITE_DOMAIN } from "@/lib/site";
import PostMenu from "./PostMenu";
import VoteButtons from "./VoteButtons";
import UserHigh from "@/components/UserHigh";
import FluffyCloud from "@/components/FluffyCloud";
import PhotoCloud from "@/components/PhotoCloud";

/** The same heaped shapes as the strain clouds (JT, 2026-12-30: round or wide, never tall). */
const HEAPS = ["heap-a", "heap-b", "heap-c"] as const;

/** The cloud behind an opened post. */
export function CloudTop() {
  return (
    <>
      <FluffyCloud className="post-cloud-bg" width={360} height={420} />
      <span className="post-cloud-top" aria-hidden="true" />
    </>
  );
}

/** JT's rule: every cloud post carries a small Let's Sesh mark. */
export function CloudMark() {
  return <p className="post-mark" aria-hidden="true">☁ {SITE_DOMAIN}</p>;
}

/** Small line above the title: the topic, then the sub-topic, brand or dispensary. Each opens that part of Posts. */
export function PostTopicLine({ post }: { post: Post }) {
  return (
    <p className="post-topic">
      <Link href={postsHref({ topic: post.topic_slug_out })}>{post.topic}</Link>
      {post.about ? (
        <>
          <span aria-hidden="true"> › </span>
          <Link href={postsHref({ topic: post.topic_slug_out, about: post.about })}>{post.about}</Link>
          {post.about_place ? <span className="post-place"> ({post.about_place})</span> : null}
        </>
      ) : null}
    </p>
  );
}

export function PostByline({ username, avatar, at }: { username: string; avatar: string | null; at: string }) {
  return (
    <p className="post-byline">
      {avatar ? <img src={avatar} alt="" width={26} height={26} /> : null}
      <Link href={`/u/${username}`}>@{username}</Link>
      {isTeam(username) ? <span className="team-tag">Let&apos;s Sesh team</span> : null}
      <UserHigh username={username} />
      <time dateTime={at} suppressHydrationWarning>{timeAgo(at)}</time>
    </p>
  );
}

/**
 * One post on the board, laid out like JT's 2021 doc: who wrote it top left, the menu top right, the topic
 * in small text over the title, comments bottom left, thumbs bottom right.
 */
export default function PostCard({ post, signedIn }: { post: Post; signedIn: boolean }) {
  const href = `/posts/${post.id}`;
  const still = post.media_kind === "video" ? post.poster_path : post.media_path;
  return (
    <article className="post-card" aria-labelledby={`post-${post.id}`}>
      <PhotoCloud className="post-cloud-bg" shape={HEAPS[post.id % 3]} seed={post.id % 1000} />
      <div className="post-card-body">
        <div className="post-card-head">
          <PostByline username={post.username} avatar={post.avatar_path} at={post.created_at} />
          <PostMenu post={post} signedIn={signedIn} />
        </div>
        <PostTopicLine post={post} />
        <h2 id={`post-${post.id}`} className="post-card-title"><Link href={href}>{post.title}</Link></h2>
        {still ? (
          <Link href={href} className="post-still" tabIndex={-1} aria-hidden="true">
            <img src={mediaUrl(still)} alt="" loading="lazy" />
            {post.media_kind === "video" ? <span className="post-play">▶</span> : null}
          </Link>
        ) : null}
        {post.body ? <p className={`post-words${still ? " short" : ""}`}>{post.body}</p> : null}
        <div className="post-card-foot">
          <Link href={`${href}#comments`} className="post-comments-link"><span className="post-comments-word">Comments: </span>{post.comments}</Link>
          <div className="post-actions"><VoteButtons post={post} signedIn={signedIn} /></div>
        </div>
        <CloudMark />
      </div>
    </article>
  );
}
