import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import TryList, { type TryItem } from "./TryList";

export const metadata: Metadata = { title: "List To Try | Let's Sesh" };

export default function TryPage() {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="page-title">
          <h1>List To Try</h1>
        </div>
        <p className="muted try-intro">Strains you want to try. When you log one, it comes off the list.</p>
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

async function Try() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/try");
  const { data } = await supabase
    .from("try_list")
    .select("id, added_at, strains (id, name), recommender:profiles!try_list_recommended_by_fkey (username)")
    .eq("user_id", auth.claims.sub)
    .order("added_at", { ascending: false });
  const items: TryItem[] = ((data ?? []) as unknown as Row[])
    .filter((r) => r.strains)
    .map((r) => ({
      id: r.id,
      strainId: r.strains!.id,
      name: r.strains!.name,
      addedOn: new Date(r.added_at).toLocaleDateString("en-US", { month: "short", day: "numeric" }),
      recommendedBy: r.recommender?.username ?? null,
    }));
  return <TryList items={items} />;
}
