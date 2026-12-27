import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import type { PostTopic } from "@/lib/posts";
import PostForm, { type BotAccount } from "./PostForm";
import "../posts.css";

export const metadata: Metadata = { title: "New post | Let's Sesh" };

export default function NewPostPage({ searchParams }: PageProps<"/posts/new">) {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="card new-post">
          <h1>New post</h1>
          <Suspense fallback={<p className="muted">Getting the topics…</p>}>
            <Form searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function Form({ searchParams }: { searchParams: PageProps<"/posts/new">["searchParams"] }) {
  const supabase = await createClient();
  const [{ data: auth }, { data: topics }, { topic, about }, { data: bots }] = await Promise.all([
    supabase.auth.getClaims(), supabase.rpc("post_topic_list"), searchParams, supabase.rpc("bot_accounts"),
  ]);
  if (!auth?.claims) redirect("/sign-up?next=/posts/new");
  const list = (topics ?? []) as PostTopic[];
  if (list.length === 0) return <p role="alert">Posts couldn&apos;t load right now. Please try again in a little while.</p>;
  const start = list.find((t) => t.slug === topic) ?? null;
  return <PostForm userId={auth.claims.sub} bots={(bots ?? []) as BotAccount[]} topics={list} startTopic={start?.id ?? null} startAbout={start && typeof about === "string" ? about.slice(0, 80) : ""} />;
}
