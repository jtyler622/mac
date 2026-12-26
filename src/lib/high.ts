/** "How High Are You?" levels (420 Hub doc). Shown next to usernames for 24 hours. */
export const HIGH_LEVELS = [
  { level: 1, label: "High Chilling" },
  { level: 2, label: "Stoned" },
  { level: 3, label: "I'm Clapped" },
  { level: 4, label: "Out of Orbit" },
] as const;

export function highLabel(level: number | null | undefined) {
  return HIGH_LEVELS.find((h) => h.level === level)?.label ?? null;
}
