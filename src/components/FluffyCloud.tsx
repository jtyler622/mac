"use client";

import { useEffect, useId, useRef, useState } from "react";

/**
 * A soft, fluffy cloud drawn as a background: round puffs of different sizes, wispy
 * edges, no hard outline, light on top and grey-blue shade underneath (JT's references,
 * 2026-12-26). It fills its parent (the parent needs position: relative) and redraws its
 * puffs for the box's real size, so tall, wide and growing boxes all keep round puffs.
 * Text goes on top in its own element, inset a little from the edges.
 *
 * width/height are only the first guess before the box is measured.
 */
export default function FluffyCloud({
  width = 420,
  height = 160,
  seed,
  className = "",
}: {
  width?: number;
  height?: number;
  seed?: number;
  className?: string;
}) {
  const rawId = useId();
  const id = rawId.replace(/[^a-zA-Z0-9]/g, "");
  const s = seed ?? hash(rawId);
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ w: width, h: height });

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect;
      if (w < 20 || h < 20) return;
      setSize((old) => (Math.abs(old.w - w) < 4 && Math.abs(old.h - h) < 4 ? old : { w: Math.round(w), h: Math.round(h) }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { w, h } = size;
  const puffs = makePuffs(w, h, s);
  const base = Math.min(w, h);
  // The middle reaches in under the puffs. Puffs stop growing at 70px, so on a big cloud (one opened
  // over the whole screen) the middle has to reach further out, or the page shows through a gap.
  const edge = Math.min(base * 0.12, 35);
  // The grey-blue shade only fills the bottom band, so text in the middle stays on white.
  const band = Math.min(60, h * 0.22);
  const shadeStart = Math.max(0, 1 - band / h);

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
        <linearGradient id={`${id}-shade`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={h}>
          <stop offset="0" stopColor="#ffffff" />
          <stop offset={shadeStart} stopColor="#f8fafc" />
          <stop offset={shadeStart + (1 - shadeStart) * 0.5} stopColor="#e3eaf1" />
          <stop offset="1" stopColor="#bccad9" />
        </linearGradient>
        <filter id={`${id}-wisp`} x="-8%" y="-8%" width="116%" height="116%">
          <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="3" seed={s % 100} result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="5" xChannelSelector="R" yChannelSelector="G" result="wispy" />
          <feGaussianBlur in="wispy" stdDeviation="0.6" />
        </filter>
        <filter id={`${id}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={Math.max(3, base * 0.025)} />
        </filter>
        <filter id={`${id}-rim`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation={Math.max(1.5, base * 0.01)} />
        </filter>
      </defs>

      {/* soft grey-blue shadow under the cloud */}
      <ellipse cx={w / 2} cy={h * 0.985} rx={w * 0.42} ry={Math.min(14, h * 0.05)} fill="#8fa3b8" opacity="0.28" filter={`url(#${id}-soft)`} />

      <g filter={`url(#${id}-wisp)`}>
        {/* a soft grey-blue rim, so the puffs stand out from a light page */}
        <g fill="#a9b9cb" opacity="0.8" filter={`url(#${id}-rim)`}>
          {puffs.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y + p.r * 0.1} r={p.r * 1.04} />
          ))}
        </g>
        {/* the body: every puff shares one top-to-bottom shade */}
        <g fill={`url(#${id}-shade)`}>
          <rect x={edge} y={edge * 1.17} width={Math.max(0, w - edge * 2)} height={Math.max(0, h - edge * 2.17)} rx={edge * 1.67} />
          {puffs.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={p.r} />
          ))}
        </g>
        {/* lit tops of the puffs, so the creases between them read as shade */}
        <g fill="#ffffff" opacity="0.85" filter={`url(#${id}-soft)`}>
          {puffs
            .filter((p) => p.y < h - band)
            .map((p, i) => (
              <circle key={i} cx={p.x - p.r * 0.15} cy={p.y - p.r * 0.25} r={p.r * 0.6} />
            ))}
          <rect x={w * 0.16} y={h * 0.2} width={w * 0.68} height={Math.max(0, h * 0.8 - band - h * 0.12)} rx={base * 0.2} />
        </g>
      </g>
    </svg>
  );
}

type Puff = { x: number; y: number; r: number };

function hash(text: string) {
  let n = 7;
  for (let i = 0; i < text.length; i++) n = (n * 31 + text.charCodeAt(i)) % 100003;
  return n;
}

/**
 * Puffs walked around a rounded box: big round ones along the top, medium ones down the
 * sides, smaller ones along a flatter bottom.
 */
function makePuffs(w: number, h: number, seed: number): Puff[] {
  let s = (seed * 9301 + 49297) % 233280;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const base = Math.min(w, h);
  const big = Math.min(base * 0.24, 70);
  const puffs: Puff[] = [];
  const along = (x0: number, y0: number, x1: number, y1: number, size: () => number) => {
    const len = Math.hypot(x1 - x0, y1 - y0);
    let t = 0;
    while (t <= len) {
      const r = size();
      const f = len === 0 ? 0 : t / len;
      puffs.push({ x: x0 + (x1 - x0) * f + (rand() - 0.5) * r * 0.3, y: y0 + (y1 - y0) * f + (rand() - 0.5) * r * 0.3, r });
      t += r * (1.05 + rand() * 0.35);
    }
  };
  const topR = () => big * (0.6 + rand() * 0.65);
  const sideR = () => big * (0.5 + rand() * 0.4);
  const lowR = () => big * (0.45 + rand() * 0.25);
  // top edge, domed a little in the middle
  along(big, big, w - big, big, topR);
  for (const p of puffs) p.y -= Math.sin((p.x / w) * Math.PI) * big * 0.25 - big * 0.1;
  // sides
  along(w - big * 0.7, big * 1.6, w - big * 0.7, h - big * 0.7, sideR);
  along(big * 0.7, big * 1.6, big * 0.7, h - big * 0.7, sideR);
  // flatter bottom
  along(big * 1.1, h - big * 0.55, w - big * 1.1, h - big * 0.55, lowR);
  // keep every puff inside the box
  for (const p of puffs) {
    p.x = Math.min(Math.max(p.x, p.r * 0.9), w - p.r * 0.9);
    p.y = Math.min(Math.max(p.y, p.r * 0.85), h - p.r * 0.85);
    // rounded, so the server and the browser print the same numbers
    for (const k of ["x", "y", "r"] as const) p[k] = Math.round(p[k] * 10) / 10;
  }
  return puffs;
}
