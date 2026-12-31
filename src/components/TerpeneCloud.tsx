import Link from "next/link";
import { terpeneColor } from "@/lib/colors";
import { terpeneHref } from "@/lib/terpenes";

// How far apart the bumps sit around the oval, clockwise from the left end. Uneven, so it reads as a cloud.
const TOP = [0.8, 1.15, 1.35, 0.95, 1.2, 0.85];
const BOTTOM = [0.9, 1.1, 0.95, 1.15, 0.9];
const H = 48;

/** One closed outline of round bumps around a wide oval: big ones on top, shallower ones along the bottom. */
function outline(w: number) {
  const rx = w / 2 - 7;
  const ry = H / 2 - 7;
  // Longer names get more bumps, not stretched ones.
  const topCount = Math.max(4, Math.round(w / 30));
  const bottomCount = Math.max(3, topCount - 1);
  const half = (sizes: number[], count: number, from: number) => {
    const steps = Array.from({ length: count }, (_, i) => sizes[i % sizes.length]);
    const total = steps.reduce((a, b) => a + b, 0);
    let at = 0;
    return steps.map((step) => {
      at += step;
      // even steps across the width, so the bumps along the top and bottom match in size
      const along = Math.min(1, at / total);
      const x = from * (2 * along - 1);
      return { x: w / 2 + x * rx, y: H / 2 - from * Math.sqrt(Math.max(0, 1 - Math.abs(x) ** 3)) * ry };
    });
  };
  const n = (v: number) => Math.round(v * 10) / 10;
  let last = { x: w / 2 - rx, y: H / 2 };
  let d = `M${n(last.x)} ${n(last.y)}`;
  const add = (points: { x: number; y: number }[], roundness: number) => {
    for (const p of points) {
      const r = Math.hypot(p.x - last.x, p.y - last.y) * roundness;
      d += `A${n(r)} ${n(r)} 0 0 1 ${n(p.x)} ${n(p.y)}`;
      last = p;
    }
  };
  add(half(TOP, topCount, 1), 0.56);
  add(half(BOTTOM, bottomCount, -1), 0.66);
  return `${d}Z`;
}

/** A terpene's name in a small oval cloud, outlined in the terpene's color (JT, 2026-12-30). Opens its page. */
export default function TerpeneCloud({ name, color }: { name: string; color: string | null }) {
  const w = Math.round(48 + name.length * 9.4); // close to the real width; the drawing stretches the last few pixels
  return (
    <Link href={terpeneHref(name)} className="terp-oval">
      <svg viewBox={`0 0 ${w} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
        <path d={outline(w)} fill="#fff" stroke={terpeneColor(color)} strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span>{name}</span>
    </Link>
  );
}
