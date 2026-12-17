import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import OnboardingWizard, { type OnboardingData } from "./OnboardingWizard";

export const metadata: Metadata = { title: "Set up your Terpene Profile | Let's Sesh" };

export default function OnboardingPage() {
  return (
    <main className="gate">
      <Suspense fallback={<div className="gate-card wide"><p className="muted">Loading…</p></div>}>
        <Onboarding />
      </Suspense>
    </main>
  );
}

async function Onboarding() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/onboarding");

  const [terpenes, effects, activities, avatars, popular, profile] = await Promise.all([
    supabase.from("terpenes").select("id, name, effect_words, smells, color").eq("onboarding", true).order("id"),
    supabase.from("effects").select("id, name").order("id"),
    supabase.from("activities").select("id, name").eq("onboarding", true).order("id"),
    supabase.from("avatars").select("id, name, image_path").order("id"),
    supabase.rpc("popular_strains", { max_count: 6 }),
    supabase.from("profiles").select("display_name").eq("id", auth.claims.sub).single(),
  ]);

  const data: OnboardingData = {
    displayName: profile.data?.display_name ?? "",
    terpenes: terpenes.data ?? [],
    effects: effects.data ?? [],
    activities: activities.data ?? [],
    avatars: avatars.data ?? [],
    popularStrains: popular.data ?? [],
  };
  return <OnboardingWizard data={data} />;
}
