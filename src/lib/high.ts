/** "How High Are You?" levels (420 Hub doc; names from JT 2026-12-26). Shown for 24 hours. */
export const HIGH_LEVELS = [
  { level: 1, label: "Chilling", short: "Chilling" },
  { level: 2, label: "Stoned", short: "Stoned" },
  { level: 3, label: "Clapped", short: "Clapped" },
  { level: 4, label: "Out Of Orbit", short: "OOO" },
] as const;

export function highLabel(level: number | null | undefined) {
  return HIGH_LEVELS.find((h) => h.level === level)?.label ?? null;
}

/** The short name for next to a username ("OOO" for Out Of Orbit). */
export function highShort(level: number | null | undefined) {
  return HIGH_LEVELS.find((h) => h.level === level)?.short ?? null;
}
