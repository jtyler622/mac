import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import { botHash } from "@/lib/ai/420bot";
import BotSettings, { type BotStatus } from "./BotSettings";
import "../posts.css";

export const metadata: Metadata = { title: "420Bot | Let's Sesh" };

export default function BotPage() {
  return (
    <>
      <SiteHeader />
      <main className="page post-page">
        <p className="post-back"><Link href="/posts">‹ Posts</Link></p>
        <h1>420Bot</h1>
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Settings />
        </Suspense>
      </main>
    </>
  );
}

async function Settings() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("bot_ai_status", { my_hash: botHash() });
  const status = ((data ?? []) as BotStatus[])[0];
  if (!status) return <p>This page is for Let&apos;s Sesh admins.</p>;
  return (
    <>
      <p className="muted">When it&apos;s on, the 420Bot accounts answer comments on their own posts and write new thought starters. Delete anything you don&apos;t like, the same way as any post.</p>
      {!botHash() ? <p className="bot-note">The AI key isn&apos;t in Amplify yet, so 420Bot can&apos;t write.</p>
        : status.bot_on && !status.connected ? <p className="bot-note">The AI key has changed. Press Save once to reconnect 420Bot.</p> : null}
      <p>Today: {status.posts_today} new posts and {status.replies_today} answers. This month: {status.uses_this_month} of {status.uses_per_month} AI uses.</p>
      {status.last_result === "failed" ? <p className="bot-note">The last try didn&apos;t work. If this stays, check your credit in the Claude Console.</p> : null}
      <BotSettings status={status} />
    </>
  );
}
