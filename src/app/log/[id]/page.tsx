import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import LogCard, { type LogCardData } from "@/components/LogCard";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Strain post | Let's Sesh" };

/** One person's strain entry on its own page, so other pages can link to it. */
export default function LogPage({ params }: PageProps<"/log/[id]">) {
  return (
    <>
      <SiteHeader />
      <main className="page cloud-page">
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <OneLog params={params} />
        </Suspense>
      </main>
    </>
  );
}

async function OneLog({ params }: { params: PageProps<"/log/[id]">["params"] }) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect(`/sign-in?next=/log/${id}`);
  const [{ data }, { data: favData }] = await Promise.all([
    supabase.from("log_cards").select("*").eq("log_id", id).maybeSingle(),
    supabase.rpc("my_favorite_strain_ids"),
  ]);
  if (!data) notFound();
  const log = data as LogCardData;
  return (
    <>
      <div className="page-title journal-title">
        <h1>{log.strain_name}</h1>
      </div>
      <ul className="clouds clouds-a" aria-label="Strain post">
        <li><LogCard log={log} myId={auth.claims.sub} favorites={((favData ?? []) as number[]).map(Number)} showHigh size="a" /></li>
      </ul>
    </>
  );
}
