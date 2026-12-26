import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import ReportQueue, { type Reported } from "./ReportQueue";
import "../posts.css";

export const metadata: Metadata = { title: "Reported posts | Let's Sesh" };

export default function ReportsPage() {
  return (
    <>
      <SiteHeader />
      <main className="page post-page">
        <p className="post-back"><Link href="/posts">‹ Posts</Link></p>
        <h1>Reported posts</h1>
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Queue />
        </Suspense>
      </main>
    </>
  );
}

async function Queue() {
  const supabase = await createClient();
  const { data: staff } = await supabase.rpc("is_staff");
  if (staff !== true) return <p>This page is for Let&apos;s Sesh moderators.</p>;
  const { data } = await supabase.rpc("reported_posts");
  return <ReportQueue initial={(data ?? []) as Reported[]} />;
}
