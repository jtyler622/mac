"use server";

import { createClient } from "@/lib/supabase/server";
import { METHODS, UNSURE } from "@/lib/consumption";
import { isQuestion, SETUP_KEY, SETUP_VERSION, setupDone } from "@/lib/setup";

export type OnboardingAnswers = {
  methods: string[];
  terpeneIds: number[];
  effectIds: number[];
  activityIds: number[];
  topicIds: number[];
  strainIds: number[];
  avatarId: number | null;
  /** The questions answered "Unsure Yet". */
  unsure: string[];
};

const ids = (value: unknown, max: number) =>
  Array.isArray(value) && value.length <= max && value.every((v) => Number.isInteger(v) && v > 0)
    ? (value as number[])
    : null;
const optionalId = (value: unknown) => (value === null || Number.isInteger(value) ? (value as number | null) : undefined);

export type SavedTerpene = { name: string; color: string | null };

export async function saveOnboarding(answers: OnboardingAnswers): Promise<{ error?: string; terpenes?: SavedTerpene[] }> {
  const terpeneIds = ids(answers.terpeneIds, 3);
  const effectIds = ids(answers.effectIds, 3);
  const activityIds = ids(answers.activityIds, 6);
  const strainIds = ids(answers.strainIds, 3);
  const avatarId = optionalId(answers.avatarId);
  const topicIds = ids(answers.topicIds, 200);
  const methods = Array.isArray(answers.methods) ? METHODS.map((m) => m.key).filter((m) => answers.methods.includes(m)) : null;
  const unsure = Array.isArray(answers.unsure) ? [...new Set(answers.unsure)].filter(isQuestion) : null;
  if (!methods || !terpeneIds || !effectIds || !activityIds || !topicIds || !strainIds || !unsure || avatarId === undefined) {
    return { error: "Something looks off with your picks. Please try again." };
  }
  // Every question needs an answer, and "Unsure Yet" counts as one.
  const empty =
    (!methods.length && !unsure.includes("method")) ||
    (!effectIds.length && !unsure.includes("effects")) ||
    (!activityIds.length && !unsure.includes("activities")) ||
    (!topicIds.length && !unsure.includes("topics")) ||
    (!strainIds.length && !unsure.includes("strains")) ||
    (!terpeneIds.length && !unsure.includes("terpenes")) ||
    (avatarId === null && !unsure.includes("avatar"));
  if (empty) return { error: "One of the steps still needs an answer. Go back and pick something, or choose Unsure Yet." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "Please sign in again." };
  const uid = data.claims.sub;

  const { data: profile, error: profileError } = await supabase.from("profiles").select("avatar_id, buddy_id").eq("id", uid).single();
  if (profileError) return { error: `We couldn't save your profile: ${profileError.message}` };
  // Unsure about a picture: keep the one they have, or give them the first cloud.
  let avatar = avatarId ?? profile.avatar_id;
  if (avatar === null) {
    const { data: first } = await supabase.from("avatars").select("id").order("id").limit(1).maybeSingle();
    avatar = first?.id ?? null;
  }

  const { error } = await supabase.rpc("save_onboarding", {
    terpene_ids: terpeneIds,
    effect_ids: effectIds,
    activity_ids: activityIds,
    strain_ids: strainIds,
    chosen_avatar_id: avatar,
    chosen_buddy_id: profile.buddy_id,
    keep_other_picks: false,
  });
  if (error) return { error: `We couldn't save your profile: ${error.message}` };

  // Picking a topic follows it in Posts. Sub-topics they follow stay as they are.
  const { data: follows, error: followsError } = await supabase.from("topic_follows").select("topic_id").eq("user_id", uid).eq("about", "");
  if (followsError) return { error: `We couldn't save your topics: ${followsError.message}` };
  const had = (follows ?? []).map((f) => f.topic_id as number);
  const added = topicIds.filter((id) => !had.includes(id));
  const dropped = had.filter((id) => !topicIds.includes(id));
  if (added.length) {
    const { error: e } = await supabase.from("topic_follows").insert(added.map((topic_id) => ({ user_id: uid, topic_id, about: "" })));
    if (e) return { error: `We couldn't save your topics: ${e.message}` };
  }
  if (dropped.length) {
    const { error: e } = await supabase.from("topic_follows").delete().eq("user_id", uid).eq("about", "").in("topic_id", dropped);
    if (e) return { error: `We couldn't save your topics: ${e.message}` };
  }

  const prefs = {
    user_id: uid,
    consumption_methods: methods.length ? methods : [UNSURE],
    updated_at: new Date().toISOString(),
  };
  let { error: prefsError } = await supabase.from("user_preferences").upsert({ ...prefs, unsure, setup_draft: null });
  // Everyone has to get through this, so nobody gets stuck because an SQL file hasn't run yet:
  // PGRST204 is a missing column, PGRST205 and 42P01 a missing table.
  if (prefsError?.code === "PGRST204") ({ error: prefsError } = await supabase.from("user_preferences").upsert(prefs));
  if (prefsError && !["PGRST205", "42P01"].includes(prefsError.code)) {
    return { error: `We couldn't save your consumption methods: ${prefsError.message}` };
  }

  // Mark the sign-in as done so the site stops sending this account here (src/proxy.ts).
  if (!setupDone(data.claims.user_metadata)) {
    const { error: markError } = await supabase.auth.updateUser({ data: { [SETUP_KEY]: SETUP_VERSION } });
    const { error: refreshError } = markError ? { error: null } : await supabase.auth.refreshSession();
    if (markError || refreshError) return { error: "Your picks are saved, but we couldn't finish up. Please tap the button again." };
  }

  // The Terpene Profile may have been built from strains or feelings, so read back what was saved.
  const { data: saved } = await supabase
    .from("profile_picks")
    .select("rank, terpenes (name, color)")
    .eq("user_id", uid)
    .eq("kind", "terpene")
    .order("rank");
  const rows = (saved ?? []) as unknown as { terpenes: SavedTerpene | null }[];
  return { terpenes: rows.flatMap((r) => (r.terpenes ? [r.terpenes] : [])) };
}
