import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import { mediaUrl, postsHref, type Post, type PostComment, type TeamAccount } from "@/lib/posts";
import { CloudMark, CloudTop, PostByline, PostTopicLine } from "../PostCard";
import PostMenu from "../PostMenu";
import VoteButtons from "../VoteButtons";
import Comments from "./Comments";
import "../posts.css";

export const metadata: Metadata = { title: "Post | Let's Sesh" };

export default function PostPage({ params }: PageProps<"/posts/[id]">) {
  return (
    <>
      <SiteHeader />
      <main className="page post-page">
        <Suspense fallback={<p className="muted">Loading post…</p>}>
          <OnePost params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function OnePost({ params }: { params: PageProps<"/posts/[id]">["params"] }) {
  const { id } = await params;
  const supabase = await createClient();
  const post = /^\d{1,15}$/.test(id)
    ? ((await supabase.rpc("posts_page", { only_post: Number(id) })).data as Post[] | null)?.[0]
    : undefined;
  if (!post) {
    return (
      <div className="card posts-empty">
        <h1>This post isn&apos;t here anymore</h1>
        <Link href="/posts" className="button-ghost">Back to Posts</Link>
      </div>
    );
  }
  const [{ data: auth }, { data: comments }] = await Promise.all([
    supabase.auth.getClaims(),
    supabase.rpc("post_comment_list", { post: post.id }),
  ]);
  const signedIn = Boolean(auth?.claims);
  const [{ data: staff }, { data: team }] = signedIn
    ? await Promise.all([supabase.rpc("is_staff"), supabase.rpc("bot_accounts")])
    : [{ data: false }, { data: [] }];

  return (
    <>
      <p className="post-back"><Link href={postsHref({ topic: post.topic_slug_out })}>‹ More in {post.topic}</Link></p>
      <article className="post-card post-full">
        <CloudTop />
        <div className="post-card-body">
          {post.hidden ? <p className="post-hidden" role="status">A few people reported this post, so it&apos;s hidden until a moderator looks at it.</p> : null}
          <div className="post-card-head">
            <PostByline username={post.username} avatar={post.avatar_path} at={post.created_at} />
            <PostMenu post={post} signedIn={signedIn} staff={staff === true} />
          </div>
          <PostTopicLine post={post} />
          <h1 className="post-card-title">{post.title}</h1>
          {post.media_kind === "photo" && post.media_path ? (
            <img className="post-media" src={mediaUrl(post.media_path)} alt={post.alt_text ?? `Photo from @${post.username}`} />
          ) : null}
          {post.media_kind === "video" && post.media_path ? (
            <video className="post-media" src={mediaUrl(post.media_path)} poster={post.poster_path ? mediaUrl(post.poster_path) : undefined} controls playsInline preload="none" aria-label={post.alt_text ?? `Video from @${post.username}`} />
          ) : null}
          {post.body ? <p className="post-full-words">{post.body}</p> : null}
          <div className="post-card-foot"><div className="post-actions"><VoteButtons post={post} signedIn={signedIn} /></div></div>
          <CloudMark />
        </div>
      </article>
      <Comments postId={post.id} initial={(comments ?? []) as PostComment[]} signedIn={signedIn} staff={staff === true} team={(team ?? []) as TeamAccount[]} />
    </>
  );
}
