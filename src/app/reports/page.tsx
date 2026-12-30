import type { Metadata } from "next";
import { Suspense } from "react";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import ReportBoard, { type BoardData } from "./ReportBoard";
import { TABS, type Tab } from "./tabs";
import "./reports.css";

export const metadata: Metadata = { title: "Reports | Let's Sesh", robots: { index: false } };

/** Moderators and admins only (JT, 2026-12-30). The database hands out nothing to anyone else. */
export default function ReportsPage({ searchParams }: PageProps<"/reports">) {
  return (
    <>
      <SiteHeader />
      <main className="page reports-page">
        <h1>Reports</h1>
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Board searchParams={searchParams} />
        </Suspense>
      </main>
    </>
  );
}

async function Board({ searchParams }: { searchParams: PageProps<"/reports">["searchParams"] }) {
  const supabase = await createClient();
  const { data: staff } = await supabase.rpc("is_staff");
  if (staff !== true) return <p>This page is for Let&apos;s Sesh moderators.</p>;
  const [seshes, posts, messages, lockouts, history, { tab }] = await Promise.all([
    supabase.rpc("mod_sesh_reports"),
    supabase.rpc("reported_posts"),
    supabase.rpc("mod_messages"),
    supabase.rpc("mod_lockouts"),
    supabase.rpc("mod_history"),
    searchParams,
  ]);
  // An empty list must mean "nothing reported", never "it didn't load".
  const error = [seshes, posts, messages, lockouts, history].find((r) => r.error)?.error;
  if (error) {
    return (
      <p className="card" role="alert">
        Reports couldn&apos;t load. If this page is brand new, supabase-m21-report-review.sql still needs to be run in Supabase. ({error.message})
      </p>
    );
  }
  const data = { seshes: seshes.data, posts: posts.data, messages: messages.data, lockouts: lockouts.data, history: history.data } as BoardData;
  return <ReportBoard data={data} initialTab={TABS.some((t) => t.id === tab) ? (tab as Tab) : "seshes"} />;
}
