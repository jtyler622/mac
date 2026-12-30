import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import { loadCheckInEntry } from "../../entry";
import SmellForm from "./SmellForm";

export const metadata: Metadata = { title: "Smell/taste? | Let's Sesh" };

/** Asked right after "Smoking", while it's still lit (JT, 2026-12-30). Always skippable: the entry is already saved. */
export default function SmellPage({ params }: PageProps<"/journal/[id]/smell">) {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="card log-card">
          <h1>Smell/taste?</h1>
          <Suspense fallback={<p className="muted">Loading…</p>}>
            <Smell params={params} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

async function Smell({ params }: { params: PageProps<"/journal/[id]/smell">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id)) notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect(`/sign-in?next=/journal/${id}/smell`);
  const entry = await loadCheckInEntry(supabase, id, auth.claims.sub);
  if (!entry) notFound();
  return <SmellForm entry={entry} />;
}
