import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import { loadCheckInEntry } from "../../entry";
import FeelForm from "./FeelForm";

export const metadata: Metadata = { title: "How do you feel? | Let's Sesh" };

/** The answer to "How do you feel?" (CheckInPrompt links here). Edibles ask "Hit" or "Not yet" first. */
export default function FeelPage({ params, searchParams }: PageProps<"/journal/[id]/feel">) {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="card log-card">
          <Suspense fallback={<><h1>How do you feel?</h1><p className="muted">Loading…</p></>}>
            <Feel params={params} searchParams={searchParams} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function Feel({ params, searchParams }: Pick<PageProps<"/journal/[id]/feel">, "params" | "searchParams">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect(`/sign-in?next=/journal/${id}/feel`);
  const [entry, { data: effects }, { data: checkIn }] = await Promise.all([
    loadCheckInEntry(supabase, id, auth.claims.sub),
    supabase.from("effects").select("id, name").order("id"),
    supabase.from("check_ins").select("method").eq("log_id", id).is("done_at", null).maybeSingle(),
  ]);
  if (!entry) notFound();
  const hit = (await searchParams).hit === "1";
  return <FeelForm entry={entry} effects={(effects ?? []) as { id: number; name: string }[]} askHit={checkIn?.method === "edible" && !hit} />;
}
