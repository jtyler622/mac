import type { Metadata } from "next";
import { Suspense } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import { cloudSizeCookie, readCloudSize } from "@/lib/cloud-size";
import type { StrainShop } from "./nearby";
import TryList, { type TryItem } from "./TryList";

export const metadata: Metadata = { title: "My List to Try | Let's Sesh" };

export default function TryPage() {
  return (
    <>
      <SiteHeader />
      <main className="page cloud-page">
        <div className="page-title journal-title">
          <h1>My List to Try</h1>
        </div>
        <p className="muted try-intro center">Strains you want to try. When you log one, it comes off the list.</p>
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Try />
        </Suspense>
      </main>
    </>
  );
}

type Row = {
  id: number;
  added_at: string;
  strains: { id: number; name: string } | null;
  recommender: { username: string } | null;
};

/** The usual terpenes and feelings of a strain. Needs supabase-m9-strain-facts.sql; without it, clouds show just the name. */
type Facts = { strain_id: number; terpenes: { name: string; color: string | null }[]; effects: string[] };

async function Try() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/try");
  const { data } = await supabase
    .from("try_list")
    .select("id, added_at, strains (id, name), recommender:profiles!try_list_recommended_by_fkey (username)")
    .eq("user_id", auth.claims.sub)
    .order("added_at", { ascending: false });
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.strains);
  const strainIds = rows.map((r) => r.strains!.id);
  // Suggested dispos need supabase-m10-suggested-dispos.sql; without it, none are shown.
  const [{ data: factRows }, { data: shopRows }] = rows.length
    ? await Promise.all([supabase.rpc("strain_facts", { strain_ids: strainIds }), supabase.rpc("strain_shops", { strain_ids: strainIds })])
    : [{ data: [] }, { data: [] }];
  const facts = new Map(((factRows ?? []) as Facts[]).map((f) => [Number(f.strain_id), f]));
  const items: TryItem[] = rows
    .map((r) => ({
      id: r.id,
      strainId: r.strains!.id,
      name: r.strains!.name,
      addedOn: new Date(r.added_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      recommendedBy: r.recommender?.username ?? null,
      terpenes: (facts.get(r.strains!.id)?.terpenes ?? []).map((t) => ({ ...t, percent: null })),
      effects: facts.get(r.strains!.id)?.effects ?? [],
    }));
  const sizeChoice = readCloudSize((await cookies()).get(cloudSizeCookie("try"))?.value);
  return <TryList items={items} shops={(shopRows ?? []) as StrainShop[]} sizeChoice={sizeChoice} />;
}
