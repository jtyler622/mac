/**
 * The profile setup every member goes through (JT, 2026-12-30). Finishing it puts this number on the
 * person's sign-in, and src/proxy.ts sends anyone without it to /onboarding.
 * Raise the number to have everyone go through it again.
 */
export const SETUP_VERSION = 1;
export const SETUP_KEY = "profile_setup";

export const setupDone = (meta: unknown) =>
  Number((meta as Record<string, unknown> | null | undefined)?.[SETUP_KEY] ?? 0) >= SETUP_VERSION;

/** The steps that need an answer. "Unsure Yet" counts as one. */
export const QUESTIONS = ["method", "effects", "activities", "topics", "strains", "terpenes", "avatar"] as const;
export type Question = (typeof QUESTIONS)[number];
export const isQuestion = (v: unknown): v is Question => QUESTIONS.includes(v as Question);

export type Named = { id: number; name: string };
export type Answers = {
  methods: string[];
  effectIds: number[];
  activityIds: number[];
  topicIds: number[];
  strains: Named[];
  terpeneIds: number[];
  avatarId: number | null;
};

/** What's saved while someone is partway through, so they can pick up where they left off. */
export type Draft = { version: number; step: string; answers: Answers; unsure: Question[] };

const numbers = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is number => Number.isInteger(x) && x > 0) : []);

/** Reads a saved draft back, or null when there's none for this version. */
export function readDraft(value: unknown): Draft | null {
  const d = value as Partial<Draft> | null;
  if (!d || typeof d !== "object" || d.version !== SETUP_VERSION || typeof d.step !== "string" || !d.answers) return null;
  const a = d.answers;
  return {
    version: SETUP_VERSION,
    step: d.step,
    unsure: Array.isArray(d.unsure) ? d.unsure.filter(isQuestion) : [],
    answers: {
      methods: Array.isArray(a.methods) ? a.methods.filter((m) => typeof m === "string") : [],
      effectIds: numbers(a.effectIds),
      activityIds: numbers(a.activityIds),
      topicIds: numbers(a.topicIds),
      strains: Array.isArray(a.strains) ? a.strains.filter((s) => Number.isInteger(s?.id) && typeof s?.name === "string") : [],
      terpeneIds: numbers(a.terpeneIds),
      avatarId: Number.isInteger(a.avatarId) ? a.avatarId : null,
    },
  };
}
