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

/** What to look for at a shop, by method. */
const LOOK_FOR: Record<(typeof METHODS)[number]["key"], string[]> = {
  bowl: ["flower"],
  pipe: ["flower"],
  roll: ["flower", "pre-rolls"],
  dab: ["concentrates"],
  edible: ["edibles"],
  vape: ["vapes"],
};

/** "flower, pre-rolls or edibles" for the methods someone picked; empty when they haven't, or aren't sure. */
export function lookFor(methods: string[]): string {
  const forms = [...new Set(METHODS.filter((m) => methods.includes(m.key)).flatMap((m) => LOOK_FOR[m.key]))];
  return forms.length > 1 ? `${forms.slice(0, -1).join(", ")} or ${forms.at(-1)}` : (forms[0] ?? "");
}
