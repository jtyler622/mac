"use server";

import { createClient } from "@/lib/supabase/server";

export type OnboardingAnswers = {
  terpeneIds: number[];
  effectIds: number[];
  activityIds: number[];
  strainIds: number[];
  avatarId: number | null;
  buddyId: number | null;
  /** First-run flow: leave feelings and activities as they are. */
  keepOtherPicks: boolean;
};

const ids = (value: unknown, max: number) =>
  Array.isArray(value) && value.length <= max && value.every((v) => Number.isInteger(v) && v > 0)
    ? (value as number[])
    : null;
const optionalId = (value: unknown) => (value === null || Number.isInteger(value) ? (value as number | null) : undefined);

export async function saveOnboarding(answers: OnboardingAnswers): Promise<{ error?: string }> {
  const terpeneIds = ids(answers.terpeneIds, 3);
  const effectIds = ids(answers.effectIds, 3);
  const activityIds = ids(answers.activityIds, 6);
  const strainIds = ids(answers.strainIds, 3);
  const avatarId = optionalId(answers.avatarId);
  const buddyId = optionalId(answers.buddyId);
  if (!terpeneIds || !effectIds || !activityIds || !strainIds || avatarId === undefined || buddyId === undefined) {
    return { error: "Something looks off with your picks. Please try again." };
  }

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "Please sign in again." };

  const { error } = await supabase.rpc("save_onboarding", {
    terpene_ids: terpeneIds,
    effect_ids: effectIds,
    activity_ids: activityIds,
    strain_ids: strainIds,
    chosen_avatar_id: avatarId,
    chosen_buddy_id: buddyId,
    keep_other_picks: answers.keepOtherPicks === true,
  });
  if (error) return { error: `We couldn't save your profile: ${error.message}` };
  return {};
}
