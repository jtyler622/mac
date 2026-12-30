import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { usableLooks } from "@/lib/looks";
import { isMethod } from "@/lib/consumption";
import OnboardingWizard, { type OnboardingData } from "./OnboardingWizard";

export const metadata: Metadata = { title: "Create your profile | Let's Sesh" };

export default function OnboardingPage() {
  return (
    <main className="gate pc">
      <Suspense fallback={<div className="gate-card wide"><p className="muted">Loading…</p></div>}>
        <Onboarding />
      </Suspense>
    </main>
  );
}

type Pick = { kind: string; terpene_id: number | null; effect_id: number | null; activity_id: number | null; source: string; strains: { id: number; name: string } | null };

async function Onboarding() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/onboarding");
  const uid = auth.claims.sub;

  const [terpenes, effects, activities, avatarRows, buddyRows, popular, profile, picks, prefs] = await Promise.all([
    supabase.from("terpenes").select("id, name, effect_words, smells, color, onboarding, terpene_effects (effect_id)").order("id"),
    supabase.from("effects").select("id, name").order("id"),
    supabase.from("activities").select("id, name").order("onboarding", { ascending: false }).order("id"),
    usableLooks<{ id: number; name: string; image_path: string }>(supabase, "avatars", "id, name, image_path", uid),
    usableLooks<{ id: number; name: string; blurb: string; image_path: string }>(supabase, "buddies", "id, name, blurb, image_path", uid),
    supabase.rpc("popular_strains", { max_count: 6 }),
    supabase.from("profiles").select("display_name, username, avatar_id, buddy_id, onboarded_at").eq("id", uid).single(),
    supabase
      .from("profile_picks")
      .select("kind, terpene_id, effect_id, activity_id, source, strains(id, name)")
      .eq("user_id", uid)
      .order("rank"),
    // Empty until supabase-m18-consumption-methods.sql has run.
    supabase.from("user_preferences").select("consumption_methods").eq("user_id", uid).maybeSingle(),
  ]);

  const mine = (picks.data ?? []) as unknown as Pick[];
  const of = (kind: string) => mine.filter((p) => p.kind === kind);

  const data: OnboardingData = {
    displayName: profile.data?.display_name ?? "",
    username: profile.data?.username ?? "",
    redo: Boolean(profile.data?.onboarded_at),
    terpenes: (terpenes.data ?? []).map(({ terpene_effects, ...t }) => ({
      ...t,
      effectIds: ((terpene_effects ?? []) as { effect_id: number }[]).map((e) => e.effect_id),
    })),
    effects: effects.data ?? [],
    activities: activities.data ?? [],
    avatars: avatarRows,
    // Before the buddies SQL has run, the table is missing: just skip the step.
    buddies: buddyRows,
    popularStrains: popular.data ?? [],
    current: {
      methods: ((prefs.data?.consumption_methods ?? []) as string[]).filter(isMethod),
      // Only terpenes the person picked themselves; learned ones are rebuilt on save.
      terpeneIds: of("terpene").filter((p) => p.source === "picked").map((p) => p.terpene_id!),
      effectIds: of("effect").map((p) => p.effect_id!),
      activityIds: of("activity").map((p) => p.activity_id!),
      strains: of("favorite_strain").flatMap((p) => (p.strains ? [p.strains] : [])),
      avatarId: profile.data?.avatar_id ?? null,
      buddyId: profile.data?.buddy_id ?? null,
    },
  };
  return <OnboardingWizard data={data} />;
}
