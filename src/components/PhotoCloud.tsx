"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";

/**
 * Realistic clouds drawn from JT's cloud pictures, as a background for text:
 * - "drift": a wide, uneven oval with ragged, wispy edges
 * - "mound": a tall heap of round puffs with a flat, shaded underside
 * - "round": an even, almost circular puff, like the site's strain and post clouds
 * It fills its parent (the parent needs position: relative) and redraws for the box's real
 * size, so a longer description or larger text makes a taller cloud, not a cropped one.
 * A color lights the underside and edges, like a sunset; the middle stays white for the words.
 */
export type PhotoCloudShape = "drift" | "mound" | "round";
/**
 * Strain clouds (JT, 2026-12-30): several uneven bumps on a wide, flat base, however tall the box is.
 * Never one dome on straight sides.
 */
export type HeapShape = "heap-a" | "heap-b" | "heap-c";
type Shape = PhotoCloudShape | HeapShape;

type Point = [number, number];
type Puff = { x: number; y: number; r: number };

/** Outlines as fractions of the box, clockwise from the left. */
const OUTLINES: Record<PhotoCloudShape, Point[]> = {
  drift: [
    [0.03, 0.47], [0.08, 0.33], [0.17, 0.22], [0.29, 0.13], [0.41, 0.05], [0.54, 0.04], [0.62, 0.1], [0.72, 0.07],
    [0.82, 0.14], [0.89, 0.28], [0.95, 0.42], [0.97, 0.57], [0.93, 0.71], [0.84, 0.8], [0.76, 0.91], [0.62, 0.93],
    [0.46, 0.95], [0.3, 0.94], [0.17, 0.87], [0.08, 0.76], [0.05, 0.62],
  ],
  mound: [
    [0.03, 0.72], [0.06, 0.56], [0.12, 0.43], [0.17, 0.27], [0.27, 0.17], [0.38, 0.07], [0.52, 0.04], [0.64, 0.08],
    [0.74, 0.17], [0.83, 0.28], [0.88, 0.43], [0.95, 0.56], [0.97, 0.72], [0.91, 0.85], [0.78, 0.91], [0.6, 0.95],
    [0.42, 0.94], [0.24, 0.92], [0.1, 0.86],
  ],
  round: [
    [0.03, 0.52], [0.05, 0.36], [0.12, 0.22], [0.23, 0.11], [0.37, 0.05], [0.52, 0.03], [0.67, 0.06], [0.8, 0.14],
    [0.9, 0.26], [0.96, 0.41], [0.97, 0.57], [0.92, 0.72], [0.83, 0.84], [0.7, 0.92], [0.54, 0.96], [0.38, 0.95],
    [0.23, 0.89], [0.11, 0.79], [0.05, 0.66],
  ],
};

/** The bumps along the top of a heap: center across, size, and how far below the top they start. */
const HEAPS: Record<HeapShape, [number, number, number][]> = {
  "heap-a": [[0.13, 0.125, 0.3], [0.35, 0.17, 0.08], [0.65, 0.19, 0], [0.88, 0.115, 0.27]],
  "heap-b": [[0.12, 0.115, 0.34], [0.36, 0.21, 0], [0.68, 0.15, 0.12], [0.87, 0.125, 0.32]],
  "heap-c": [[0.12, 0.115, 0.3], [0.32, 0.18, 0.03], [0.57, 0.15, 0.01], [0.76, 0.14, 0.13], [0.9, 0.095, 0.35]],
};

export default function PhotoCloud({
  shape,
  id: givenId,
  color,
  seed = 0,
  className = "",
}: {
  shape: Shape;
  id?: string;
  color?: string;
  /** A different whole number gives a slightly different cloud, for lists. Odd ones are mirrored. */
  seed?: number;
  className?: string;
}) {
  const ownId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const id = givenId ?? ownId;
  const ref = useRef<SVGSVGElement>(null);
  const [{ w, h }, setSize] = useState({ w: 640, h: 380 });

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      if (width < 20 || height < 20) return;
      setSize((old) =>
        Math.abs(old.w - width) < 4 && Math.abs(old.h - height) < 4 ? old : { w: Math.round(width), h: Math.round(height) },
      );
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { outline, puffs } = useMemo(() => drawCloud(shape, w, h, seed), [shape, w, h, seed]);
  const base = Math.min(w, h);
  const heaped = shape !== "drift";
  const lumpy = shape in HEAPS;
  const lit = (gray: string, percent: number) => (color ? `color-mix(in srgb, ${color} ${percent}%, ${gray})` : gray);

  return (
    <svg
      ref={ref}
      className={`fluffy-cloud ${className}`}
      viewBox={`0 0 ${w} ${h}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <radialGradient id={`${id}-puff`} cx="0.38" cy="0.28" r="0.8">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.55" stopColor="#fafcfe" />
          <stop offset="1" style={{ stopColor: lit(heaped ? "#c6d1dd" : "#eef2f6", 30) }} />
        </radialGradient>
        {/* never higher than the last row or two, so large text stays off the darkest colors */}
        <linearGradient id={`${id}-under`} gradientUnits="userSpaceOnUse" x1="0" y1={h - (color ? Math.min(h * 0.34, 135) : Math.min(h * 0.24, 70))} x2="0" y2={h * 0.97}>
          <stop offset="0" style={{ stopColor: lit(color ? "#8494a6" : "#b4c3d3", 85) }} stopOpacity="0" />
          <stop offset="1" style={{ stopColor: lit(color ? "#8494a6" : "#b4c3d3", 85) }} stopOpacity={lumpy ? 0.6 : 0.9} />
        </linearGradient>
        <path id={`${id}-outline`} d={outline} />
        <clipPath id={`${id}-clip`}>
          <use href={`#${id}-outline`} />
        </clipPath>
        {/* Rough edges: big slow noise tears the outline, small noise frays it. */}
        <filter id={`${id}-edge`} x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence type="fractalNoise" baseFrequency={heaped ? 0.05 : 0.035} numOctaves="5" seed="8" result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale={heaped ? 11 : Math.min(30, round(base * 0.09))} xChannelSelector="R" yChannelSelector="G" result="torn" />
          <feGaussianBlur in="torn" stdDeviation={heaped ? 0.5 : 0.9} />
        </filter>
        <filter id={`${id}-soft`} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation={base * 0.06} />
        </filter>
        <filter id={`${id}-rim`} x="-10%" y="-10%" width="120%" height="120%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
      </defs>

      {/* the color glowing onto the page around the cloud */}
      {color && <ellipse cx={w / 2} cy={h * 0.6} rx={w * 0.47} ry={h * 0.42} fill={color} opacity="0.45" filter={`url(#${id}-soft)`} />}

      <g filter={`url(#${id}-edge)`}>
        {/* a blue-grey rim, so a white cloud stands out from the cream page */}
        <use
          href={`#${id}-outline`}
          y="3"
          style={{ fill: lit("#93a8be", 65), stroke: lit("#93a8be", 65) }}
          strokeWidth="3"
          opacity="0.75"
          filter={`url(#${id}-rim)`}
        />
        {/* loose wisps drifting off the sides */}
        {!heaped && (
          <g fill="#f6f9fc">
            <ellipse cx={w * 0.95} cy={h * 0.32} rx={w * 0.045} ry={h * 0.018} transform={`rotate(-18 ${w * 0.95} ${h * 0.32})`} />
            <ellipse cx={w * 0.05} cy={h * 0.74} rx={w * 0.04} ry={h * 0.02} transform={`rotate(12 ${w * 0.05} ${h * 0.74})`} />
          </g>
        )}
        <use href={`#${id}-outline`} fill="#fbfcfe" />
        <g fill={`url(#${id}-puff)`}>
          {puffs.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={p.r} />)}
        </g>
        <g clipPath={`url(#${id}-clip)`}>
          {heaped ? (
            <>
              {/* keeps the puffs faint behind the words */}
              <ellipse cx={w * 0.5} cy={h * 0.52} rx={w * 0.36} ry={h * 0.3} fill="#ffffff" opacity="0.8" filter={`url(#${id}-soft)`} />
              <rect width={w} height={h} fill={`url(#${id}-under)`} />
            </>
          ) : (
            <>
              <g filter={`url(#${id}-soft)`}>
                <ellipse cx={w * 0.5} cy={h * 0.54} rx={w * 0.44} ry={h * 0.38} fill="#fbfcfe" />
              </g>
              {/* the shade sits underneath, so the words stay on white */}
              <rect width={w} height={h} fill={`url(#${id}-under)`} />
            </>
          )}
        </g>
      </g>
    </svg>
  );
}

/** Same numbers on the server and in the browser, so the first paint matches. */
const round = (n: number) => Math.round(n * 10) / 10;

function drawCloud(shape: Shape, w: number, h: number, seed: number) {
  let s = { drift: 977, mound: 4211, round: 7919, "heap-a": 2503, "heap-b": 3301, "heap-c": 5147 }[shape] + seed * 613;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const heaped = shape !== "drift";
  const unit = Math.min(w, h, 420);
  // A box much taller than it is wide keeps the cloud's own top and bottom, with longer sides between.
  const tall = Math.min(h, w);
  const lumpy = shape in HEAPS;
  const box = lumpy
    ? heap(HEAPS[shape as HeapShape], w, h, rand)
    : OUTLINES[shape as PhotoCloudShape].map(([x, y]): Point => [x * w, y < 0.5 ? y * tall : h - (1 - y) * tall]);
  // Mirrored points are reversed too, so they still run clockwise (see the path below).
  const turned = seed % 2 ? box.map(([x, y]): Point => [w - x, y]).reverse() : box;
  const pts = lumpy ? turned : smooth(turned);

  // Puffs along the outline, pulled in by most of their radius so they stay in the box.
  const edge: Puff[] = [];
  let next = 0;
  let walked = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [px, py] = pts[(i + pts.length - 1) % pts.length];
    walked += Math.hypot(x - px, y - py);
    if (walked < next) continue;
    const low = y > h * 0.8;
    const r = unit * (lumpy ? (low ? 0.04 + rand() * 0.025 : 0.05 + rand() * 0.045) : heaped ? (low ? 0.05 + rand() * 0.03 : 0.07 + rand() * 0.065) : low ? 0.03 + rand() * 0.04 : 0.04 + rand() * 0.09);
    const dx = w / 2 - x;
    const dy = h / 2 - y;
    const d = Math.hypot(dx, dy) || 1;
    edge.push({ x: round(x + (dx / d) * r * 0.75), y: round(y + (dy / d) * r * 0.75), r: round(r) });
    next = walked + r * (heaped ? 0.95 : 0.8);
  }

  // Heaped clouds: rings of puffs step inward, each one in front of the last.
  const inner: Puff[] = [];
  if (heaped) {
    for (const ring of [0.8, 0.62]) {
      const step = Math.round(pts.length / (ring * 26));
      for (let i = 0; i < pts.length; i += step) {
        const [x, y] = pts[i];
        inner.push({
          x: round(w / 2 + (x - w / 2) * ring),
          y: round(h * 0.56 + (y - h * 0.56) * ring),
          r: round(unit * (0.09 + rand() * 0.06)),
        });
      }
    }
    inner.sort((a, b) => a.y - b.y);
  }

  const puffs = [...edge, ...inner];
  // One path for the whole silhouette. Every piece runs clockwise, so overlaps stay filled.
  const outline =
    `M${pts.map(([x, y]) => `${round(x)} ${round(y)}`).join("L")}Z` +
    puffs.map(({ x, y, r }) => `M${round(x - r)} ${y}a${r} ${r} 0 1 1 ${round(2 * r)} 0a${r} ${r} 0 1 1 ${round(-2 * r)} 0Z`).join("");
  return { outline, puffs };
}

/** The edge of a heap: its top bumps, smaller ones down each side, and a flat row underneath, traced from the middle. */
function heap(top: [number, number, number][], w: number, h: number, rand: () => number): Point[] {
  const v = Math.min(w, h / 0.7); // how tall a bump as wide as the cloud would be
  const lobes = top.map(([x, r, y]) => ({ x: x * w, y: (y + r) * v, rx: r * w, ry: r * v }));
  for (const side of [0, 1]) {
    for (let y = 0.6 * v + rand() * 0.06 * v; y < h - 0.24 * v; y += (0.24 + rand() * 0.08) * v) {
      const r = 0.12 + rand() * 0.05;
      const x = r + 0.005 + rand() * 0.04;
      lobes.push({ x: (side ? 1 - x : x) * w, y, rx: r * w, ry: r * v });
    }
  }
  for (const [x, r] of [[0.14, 0.135], [0.32, 0.13], [0.5, 0.14], [0.68, 0.13], [0.86, 0.135]]) {
    const ry = r * 0.95 * v;
    lobes.push({ x: x * w, y: h * 0.985 - ry - rand() * 0.012 * v, rx: r * w, ry });
  }
  const middle = { l: 0.17 * w, r: 0.83 * w, t: 0.27 * v, b: h - 0.08 * v };
  const inside = (x: number, y: number) =>
    (x > middle.l && x < middle.r && y > middle.t && y < middle.b) || lobes.some((o) => ((x - o.x) / o.rx) ** 2 + ((y - o.y) / o.ry) ** 2 < 1);
  const [cx, cy] = [w / 2, h * 0.55];
  const far = Math.hypot(w, h) / 2 + 10;
  const steps = 200;
  return Array.from({ length: steps }, (_, i): Point => {
    const a = Math.PI + (i / steps) * 2 * Math.PI; // clockwise from the left
    let d = far;
    while (d > 0 && !inside(cx + Math.cos(a) * d, cy + Math.sin(a) * d)) d -= 1.5;
    return [round(cx + Math.cos(a) * d), round(cy + Math.sin(a) * d)];
  });
}

/** A closed curve through the points (Catmull-Rom). */
function smooth(p: Point[]): Point[] {
  const out: Point[] = [];
  const n = p.length;
  for (let i = 0; i < n; i++) {
    const [a, b, c, d] = [p[(i + n - 1) % n], p[i], p[(i + 1) % n], p[(i + 2) % n]];
    for (let k = 0; k < 12; k++) {
      const t = k / 12;
      const at = (j: 0 | 1) =>
        0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t ** 3);
      out.push([at(0), at(1)]);
    }
  }
  return out;
}
