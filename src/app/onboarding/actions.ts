"use server";

import { createClient } from "@/lib/supabase/server";
import { isMethod, METHODS, UNSURE } from "@/lib/consumption";

export type OnboardingAnswers = {
  methods: string[];
  terpeneIds: number[];
  effectIds: number[];
  activityIds: number[];
  strainIds: number[];
  avatarId: number | null;
  buddyId: number | null;
};

const ids = (value: unknown, max: number) =>
  Array.isArray(value) && value.length <= max && value.every((v) => Number.isInteger(v) && v > 0)
    ? (value as number[])
    : null;
/** Known methods only, no repeats, and "I don't know" only on its own. */
const cleanMethods = (value: unknown) =>
  Array.isArray(value) &&
  value.length <= METHODS.length &&
  value.every(isMethod) &&
  new Set(value).size === value.length &&
  (value.length <= 1 || !value.includes(UNSURE))
    ? (value as string[])
    : null;
const optionalId = (value: unknown) => (value === null || Number.isInteger(value) ? (value as number | null) : undefined);

export type SavedTerpene = { name: string; color: string | null };

export async function saveOnboarding(answers: OnboardingAnswers): Promise<{ error?: string; terpenes?: SavedTerpene[] }> {
  const terpeneIds = ids(answers.terpeneIds, 3);
  const effectIds = ids(answers.effectIds, 3);
  const activityIds = ids(answers.activityIds, 6);
  const strainIds = ids(answers.strainIds, 3);
  const avatarId = optionalId(answers.avatarId);
  const buddyId = optionalId(answers.buddyId);
  const methods = cleanMethods(answers.methods);
  if (!methods || !terpeneIds || !effectIds || !activityIds || !strainIds || avatarId === undefined || buddyId === undefined) {
    return { error: "Something looks off with your picks. Please try again." };
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "Please sign in again." };

  const uid = data.claims.sub;

  const { error: methodsError } = await supabase
    .from("user_preferences")
    .upsert({ user_id: uid, consumption_methods: methods, updated_at: new Date().toISOString() });
  // Nobody should get stuck signing up because the table's SQL hasn't run yet.
  if (methodsError && !["PGRST205", "42P01"].includes(methodsError.code)) {
    return { error: `We couldn't save your consumption methods: ${methodsError.message}` };
  }

  const { error } = await supabase.rpc("save_onboarding", {
    terpene_ids: terpeneIds,
    effect_ids: effectIds,
    activity_ids: activityIds,
    strain_ids: strainIds,
    chosen_avatar_id: avatarId,
    chosen_buddy_id: buddyId,
    keep_other_picks: false,
  });
  if (error) return { error: `We couldn't save your profile: ${error.message}` };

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
