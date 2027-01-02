/** Quick logging (JT, 2026-12-29): one tap says how, and "How do you feel?" comes later: start_check_in in the database sets how long. */
export const LOG_METHODS = [
  { key: "smoked", label: "Smoked", icon: "💨" },
  { key: "smoking", label: "Smoking", icon: "🔥" },
  { key: "edible", label: "Edible", icon: "🍬" },
] as const;
export type LogMethod = (typeof LOG_METHODS)[number]["key"];

export const isLogMethod = (v: unknown): v is LogMethod => LOG_METHODS.some((m) => m.key === v);

/** Most smells on one entry (JT, 2026-12-18). */
export const MAX_SMELLS = 6;
/** Most feelings on one entry. */
export const MAX_FEELINGS = 10;
