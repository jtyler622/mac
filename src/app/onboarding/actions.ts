"use server";

import { createClient } from "@/lib/supabase/server";

export type OnboardingAnswers = {
  terpeneIds: number[];
  effectIds: number[];
  activityIds: number[];
  strainIds: number[];
  avatarId: number | null;
};

const ids = (value: unknown, max: number) =>
  Array.isArray(value) && value.length <= max && value.every((v) => Number.isInteger(v) && v > 0)
    ? (value as number[])
    : null;

export async function saveOnboarding(answers: OnboardingAnswers): Promise<{ error?: string }> {
  const terpeneIds = ids(answers.terpeneIds, 3);
  const effectIds = ids(answers.effectIds, 3);
  const activityIds = ids(answers.activityIds, 5);
  const strainIds = ids(answers.strainIds, 3);
  const avatarId = answers.avatarId === null || Number.isInteger(answers.avatarId) ? answers.avatarId : undefined;
  if (!terpeneIds || !effectIds || !activityIds || !strainIds || avatarId === undefined) {
    return { error: "Something looks off with your picks. Please try again." };
  }
  if (effectIds.length === 0) return { error: "Pick at least one feeling." };

  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  if (!data?.claims) return { error: "Please sign in again." };

  const { error } = await supabase.rpc("save_onboarding", {
    terpene_ids: terpeneIds,
    effect_ids: effectIds,
    activity_ids: activityIds,
    strain_ids: strainIds,
    chosen_avatar_id: avatarId,
  });
  if (error) return { error: "We couldn't save your profile. Please try again." };
  return {};
}
