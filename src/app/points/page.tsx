import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import { MERCH_URL } from "@/lib/site";
import PointsShop, { type ShopItem } from "./PointsShop";

// "Points Place" is JT's placeholder name.
export const metadata: Metadata = { title: "Points Place | Let's Sesh" };

export default function PointsPage() {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <div className="page-title">
          <div>
            <h1>Points Place</h1>
            <p className="muted">Earn 1 Joint Point for every strain you log and every day you check in on your journal, plus every one people give your logs, posts and live sesh comments, then swap them for new looks.</p>
          </div>
        </div>
        <Suspense fallback={<p className="muted">Loading…</p>}>
          <Shop />
        </Suspense>
      </main>
    </>
  );
}

async function Shop() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/points");
  const [{ data: pts }, { data: items }, { data: bought }, { data: myBorder }, { data: me }] = await Promise.all([
    supabase.rpc("my_points"),
    supabase.from("shop_items").select("*").order("sort").order("id"),
    supabase.from("point_purchases").select("item_id").eq("user_id", auth.claims.sub),
    supabase.rpc("my_sesh_border"),
    supabase.from("profiles").select("buddy_id").eq("id", auth.claims.sub).maybeSingle(),
  ]);
  const usingBorder = ((myBorder ?? []) as { item_id: number }[])[0]?.item_id ?? null;
  const balance = ((pts ?? []) as { earned: number; spent: number; balance: number }[])[0] ?? { earned: 0, spent: 0, balance: 0 };
  const owned = new Set(((bought ?? []) as { item_id: number }[]).map((b) => b.item_id));
  return <PointsShop balance={balance} items={(items ?? []) as ShopItem[]} owned={[...owned]} merchUrl={MERCH_URL} usingBorder={usingBorder} usingBuddy={(me as { buddy_id: number | null } | null)?.buddy_id ?? null} />;
}
