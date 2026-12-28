import type { PhotoCloudShape } from "@/components/PhotoCloud";

/**
 * How each cloud in a list looks (JT, 2026-12-28): the shape comes from how the terpene or strain
 * makes people feel, the size from how much there is to say about it.
 */
export type CloudLook = { shape: PhotoCloudShape; size: "s" | "m" | "l" };
/** A log with nothing but the strain is a thin wisp (JT, 2026-12-28). */
export type StrainLook = CloudLook | { shape: "wisp"; size: "s" };

const SHAPE_FOR: Record<PhotoCloudShape, string[]> = {
  // low, wide and drifting: the calm ones
  drift: ["Relax", "Sleepy", "Sedative", "Calming", "Grounding"],
  // a tall heap climbing up: the lifted ones
  mound: ["Energetic", "Uplifted", "Euphoric", "Happy", "Giggly", "Stimulating", "Creative", "Alert", "Aroused", "Hungry"],
  // even and settled: clear heads and comfort
  round: ["Clarity", "Focused", "Relief", "Anti-Pain", "Anti-Anxiety", "Anti-Appetite"],
};
const SHAPES: PhotoCloudShape[] = ["mound", "round", "drift"];
/** Settles it when the feelings don't, or when none are listed. */
const SHAPE_FOR_TYPE: Record<string, PhotoCloudShape> = { indica: "drift", sativa: "mound", hybrid: "round" };

type Item = { feelings: string[]; type?: string | null; size: CloudLook["size"] };

/** One look per cloud, in order. If a cloud's best match is the shape just before it, it gets its next best. */
function cloudLooks(items: Item[], perRow: number): CloudLook[] {
  const out: CloudLook[] = [];
  for (const { feelings, type, size } of items) {
    const matches = (s: PhotoCloudShape) =>
      feelings.filter((f) => SHAPE_FOR[s].includes(f)).length + (type && SHAPE_FOR_TYPE[type] === s ? 0.5 : 0);
    const before = out.at(-1)?.shape;
    const above = out.at(-Math.max(perRow, 2))?.shape; // the cloud right above; only settles ties
    const shape = SHAPES.filter((s) => s !== before).sort(
      (a, b) => matches(b) - matches(a) || Number(a === above) - Number(b === above),
    )[0];
    out.push({ shape, size });
  }
  return out;
}

export function terpeneLooks(terpenes: { known_for: string[]; smells: string[] }[]) {
  return cloudLooks(
    terpenes.map((t) => {
      const facts = t.known_for.length + t.smells.length;
      return { feelings: t.known_for, size: facts <= 3 ? "s" : facts <= 5 ? "m" : "l" };
    }),
    3,
  );
}

type Strain = {
  type: string | null;
  notes: string | null;
  terpenes: unknown[];
  effects: string[];
  smells?: string[];
  activities: string[];
  brand?: string | null;
  hearts?: number | null;
  dispensaryName?: string | null;
  dispensary_name?: string | null;
};

const isBare = (d: Strain) =>
  !d.notes?.trim() && !d.brand && !d.hearts && !d.dispensaryName && !d.dispensary_name &&
  d.terpenes.length + d.effects.length + (d.smells?.length ?? 0) + d.activities.length === 0;

/** For strain clouds. A note counts for more, since it takes up more of the cloud. `wisps` false turns thin wisps off. */
export function strainLooks(strains: Strain[], perRow = 2, wisps = true): StrainLook[] {
  const bare = strains.map((d) => wisps && isBare(d));
  const looks = cloudLooks(
    strains.filter((_, i) => !bare[i]).map((d) => {
      const facts = d.terpenes.length + d.effects.length + (d.smells?.length ?? 0) + d.activities.length + (d.notes?.trim() ? 4 : 0);
      return { feelings: d.effects, type: d.type, size: facts <= 4 ? "s" : facts <= 9 ? "m" : "l" };
    }),
    perRow,
  );
  let next = 0;
  return bare.map((b) => (b ? { shape: "wisp", size: "s" } : looks[next++]));
}
