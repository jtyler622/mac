import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { safeNextPath } from "@/lib/age";
import { HOME_PATH } from "@/lib/home";
import { createClient } from "@/lib/supabase/server";
import { usableLooks } from "@/lib/looks";
import { isMethod, UNSURE } from "@/lib/consumption";
import { isQuestion, readDraft, setupDone, type Answers } from "@/lib/setup";
import CatchUp from "./CatchUp";
import OnboardingWizard, { type OnboardingData } from "./OnboardingWizard";

export const metadata: Metadata = { title: "Create your profile | Let's Sesh" };

export default function OnboardingPage({ searchParams }: PageProps<"/onboarding">) {
  return (
    <main className="gate pc">
      <Suspense fallback={<div className="gate-card wide"><p className="muted">Loading…</p></div>}>
        <Onboarding searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

type Pick = { kind: string; terpene_id: number | null; effect_id: number | null; activity_id: number | null; source: string; strains: { id: number; name: string } | null };

async function Onboarding({ searchParams }: { searchParams: PageProps<"/onboarding">["searchParams"] }) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/onboarding");
  const uid = auth.claims.sub;
  const asked = (await searchParams).next;
  const next = typeof asked === "string" ? safeNextPath(asked) : "/";
  const goTo = next === "/" ? HOME_PATH : next;

  const done = setupDone(auth.claims.user_metadata);
  if (!done) {
    // They may have finished on another device; this one just hasn't heard yet.
    const { data: fresh } = await supabase.auth.getUser();
    if (setupDone(fresh.user?.user_metadata)) return <CatchUp goTo={goTo} />;
  }

  const [terpenes, effects, activities, topics, avatarRows, popular, profile, picks, follows, prefs] = await Promise.all([
    supabase.from("terpenes").select("id, name, effect_words, smells, color, onboarding, terpene_effects (effect_id)").order("id"),
    supabase.from("effects").select("id, name").order("id"),
    supabase.from("activities").select("id, name, onboarding").order("onboarding", { ascending: false }).order("id"),
    supabase.from("post_topics").select("id, slug, name").order("sort").order("name"),
    usableLooks<{ id: number; name: string; image_path: string }>(supabase, "avatars", "id, name, image_path", uid),
    supabase.rpc("popular_strains", { max_count: 6 }),
    supabase.from("profiles").select("display_name, avatar_id, onboarded_at").eq("id", uid).single(),
    supabase
      .from("profile_picks")
      .select("kind, terpene_id, effect_id, activity_id, source, strains(id, name)")
      .eq("user_id", uid)
      .order("rank"),
    supabase.from("topic_follows").select("topic_id").eq("user_id", uid).eq("about", ""),
    // "*" so the newer columns (setup_draft, unsure) show up once their SQL has run.
    supabase.from("user_preferences").select("*").eq("user_id", uid).maybeSingle(),
  ]);

  const mine = (picks.data ?? []) as unknown as Pick[];
  const of = (kind: string) => mine.filter((p) => p.kind === kind);
  const saved = (prefs.data ?? {}) as { consumption_methods?: string[]; unsure?: string[]; setup_draft?: unknown };
  const methods = (saved.consumption_methods ?? []).filter(isMethod);

  const current: Answers = {
    methods: methods.filter((m) => m !== UNSURE),
    // Only terpenes the person picked themselves; learned ones are rebuilt on save.
    terpeneIds: of("terpene").filter((p) => p.source === "picked").map((p) => p.terpene_id!),
    effectIds: of("effect").map((p) => p.effect_id!),
    activityIds: of("activity").map((p) => p.activity_id!),
    topicIds: (follows.data ?? []).map((f) => f.topic_id as number),
    strains: of("favorite_strain").flatMap((p) => (p.strains ? [p.strains] : [])),
    avatarId: profile.data?.avatar_id ?? null,
  };
  const draft = done ? null : readDraft(saved.setup_draft);
  const known = (rows: { id: number }[] | null, list: number[]) => list.filter((id) => (rows ?? []).some((r) => r.id === id));
  const answers = draft?.answers ?? current;

  const data: OnboardingData = {
    userId: uid,
    displayName: profile.data?.display_name ?? "",
    editing: done,
    returning: Boolean(profile.data?.onboarded_at),
    goTo,
    terpenes: (terpenes.data ?? []).map(({ terpene_effects, ...t }) => ({
      ...t,
      effectIds: ((terpene_effects ?? []) as { effect_id: number }[]).map((e) => e.effect_id),
    })),
    effects: effects.data ?? [],
    activities: activities.data ?? [],
    topics: topics.data ?? [],
    avatars: avatarRows,
    popularStrains: popular.data ?? [],
    startAt: draft?.step ?? null,
    answers: {
      ...answers,
      methods: answers.methods.filter((m) => isMethod(m) && m !== UNSURE),
      // Anything taken off the site since the draft was saved drops out.
      terpeneIds: known(terpenes.data, answers.terpeneIds),
      effectIds: known(effects.data, answers.effectIds),
      activityIds: known(activities.data, answers.activityIds),
      topicIds: known(topics.data, answers.topicIds),
      avatarId: known(avatarRows, answers.avatarId ? [answers.avatarId] : [])[0] ?? null,
    },
    unsure: draft?.unsure ?? [...(saved.unsure ?? []).filter(isQuestion), ...(methods.includes(UNSURE) ? (["method"] as const) : [])],
  };
  return <OnboardingWizard initial={data} />;
}
