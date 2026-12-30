/** Ways to consume, asked first when someone creates their profile (JT, 2026-12-29). */
export const METHODS = [
  { key: "bowl", name: "Bowl", hint: "Bong or bubbler" },
  { key: "pipe", name: "Pipe", hint: "Hand pipe" },
  { key: "roll", name: "Roll", hint: "Joint or blunt" },
  { key: "dab", name: "Dab", hint: "Rig or pen" },
  { key: "edible", name: "Edible", hint: "Gummies, drinks" },
  { key: "vape", name: "Vape", hint: "Cart or dry herb" },
] as const;

/** "I don't know": picking it clears the others, and picking another clears it. */
export const UNSURE = "unsure";
export type MethodKey = (typeof METHODS)[number]["key"] | typeof UNSURE;

export const isMethod = (v: unknown): v is MethodKey => v === UNSURE || METHODS.some((m) => m.key === v);
