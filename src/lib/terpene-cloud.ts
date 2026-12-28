import type { PhotoCloudShape } from "@/components/PhotoCloud";
import type { LibraryTerpene } from "@/lib/terpenes";

/**
 * Which cloud a terpene gets in the list (JT, 2026-12-28): the shape comes from what it's known
 * for, the size from how much there is to say about it.
 */
const SHAPE_FOR: Record<PhotoCloudShape, string[]> = {
  // low, wide and drifting: the calm ones
  drift: ["Relax", "Sleepy", "Sedative", "Calming", "Grounding"],
  // a tall heap climbing up: the lifted ones
  mound: ["Energetic", "Uplifted", "Euphoric", "Happy", "Giggly", "Stimulating", "Creative", "Alert", "Aroused", "Hungry"],
  // even and settled: clear heads and comfort
  round: ["Clarity", "Focused", "Relief", "Anti-Pain", "Anti-Anxiety", "Anti-Appetite"],
};
const SHAPES: PhotoCloudShape[] = ["mound", "round", "drift"];

export type TerpeneCloud = { shape: PhotoCloudShape; size: "s" | "m" | "l" };

/** One cloud per terpene, in order. If a terpene's best match is the shape just before it, it gets its next best. */
export function terpeneClouds(terpenes: LibraryTerpene[]): TerpeneCloud[] {
  const out: TerpeneCloud[] = [];
  for (const t of terpenes) {
    const matches = (s: PhotoCloudShape) => t.known_for.filter((k) => SHAPE_FOR[s].includes(k)).length;
    const before = out.at(-1)?.shape;
    const above = out.at(-3)?.shape; // in rows of three, the cloud right above; only settles ties
    const shape = SHAPES.filter((s) => s !== before).sort((a, b) => matches(b) - matches(a) || Number(a === above) - Number(b === above))[0];
    const facts = t.known_for.length + t.smells.length;
    out.push({ shape, size: facts <= 3 ? "s" : facts <= 5 ? "m" : "l" });
  }
  return out;
}
