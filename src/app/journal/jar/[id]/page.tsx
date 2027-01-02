import type { Metadata } from "next";
import { Suspense } from "react";
import { notFound, redirect } from "next/navigation";
import AdSlot from "@/components/AdSlot";
import SiteHeader from "@/components/SiteHeader";
import { recap } from "@/lib/jar";
import { createClient } from "@/lib/supabase/server";
import PickedForYou from "../../PickedForYou";
import EmptyJar from "./EmptyJar";
import "../jar.css";

export const metadata: Metadata = { title: "That's the jar! | Let's Sesh" };

/** A finished jar: what it was like, "Would you get it again?", and strains to try next. */
export default function JarPage({ params }: PageProps<"/journal/jar/[id]">) {
  return (
    <>
      <SiteHeader />
      <main className="page cloud-page empty-jar">
        <Suspense fallback={<p className="muted center">Loading your jar…</p>}>
          <Finished params={params} />
        </Suspense>
        {/* Phones and tablets; computers already have the ad at the bottom left. */}
        <AdSlot inline />
      </main>
    </>
  );
}

async function Finished({ params }: Pick<PageProps<"/journal/jar/[id]">, "params">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id < 1) notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect(`/sign-in?next=/journal/jar/${id}`);
  const userId = auth.claims.sub;
  const [{ data }, { data: effects }, { data: picks }] = await Promise.all([
    supabase.from("jars").select("id, log_id, closed_at, again, strains (name), strain_logs (hearts), jar_check_ins (day, hour, effect_ids)").eq("id", id).eq("user_id", userId).maybeSingle(),
    supabase.from("effects").select("id, name"),
    supabase.from("profile_picks").select("rank, effects (name)").eq("user_id", userId).eq("kind", "effect").order("rank"),
  ]);
  const jar = data as unknown as {
    log_id: number | null; closed_at: string | null; again: "yes" | "maybe" | "no" | null; strains: { name: string } | null;
    strain_logs: { hearts: number | null } | null; jar_check_ins: { day: string; hour: number; effect_ids: number[] }[];
  } | null;
  if (!jar) notFound();
  // Put back, or an old link: the Journal shows open jars.
  if (!jar.closed_at) redirect("/journal");
  const names = new Map(((effects ?? []) as { id: number; name: string }[]).map((e) => [e.id, e.name]));
  const checkIns = jar.jar_check_ins
    .map((c) => ({ day: c.day, hour: c.hour, feelings: c.effect_ids.flatMap((e) => names.get(e) ?? []) }))
    .filter((c) => c.feelings.length).sort((a, b) => a.day.localeCompare(b.day));
  const goals = ((picks ?? []) as unknown as { effects: { name: string } | null }[]).flatMap((p) => (p.effects ? [p.effects.name] : []));
  return (
    <>
      <EmptyJar id={id} logId={jar.log_id} strain={jar.strains?.name ?? "Unknown strain"} recap={recap(checkIns)} clouds={checkIns.map((c) => c.feelings[0])} hearts={jar.strain_logs?.hearts ?? null} again={jar.again} />
      <PickedForYou userId={userId} goals={goals} quiet />
    </>
  );
}
