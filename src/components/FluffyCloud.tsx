import { useId } from "react";

/**
 * A soft, fluffy cloud drawn as a background: many round puffs of different
 * sizes, wispy edges, no hard outline, light on top and grey-blue shade
 * underneath (JT's references, 2026-12-26). Put it inside a positioned box;
 * it fills the box. Text goes on top in its own element.
 *
 * width/height set the cloud's proportions (it stretches a little to fit the
 * box). Any page can share it: How High, Posts, strain clouds.
 */
export default function FluffyCloud({
  width = 420,
  height = 160,
  seed = 7,
  className = "",
}: {
  width?: number;
  height?: number;
  seed?: number;
  className?: string;
}) {
  const id = useId().replace(/:/g, "");
  const puffs = makePuffs(width, height, seed);
  const pad = 14;
  return (
    <svg
      className={`fluffy-cloud ${className}`}
      viewBox={`${-pad} ${-pad} ${width + pad * 2} ${height + pad * 2}`}
      preserveAspectRatio="none"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <linearGradient id={`${id}-shade`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={height}>
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="0.5" stopColor="#f8fafc" />
          <stop offset="0.74" stopColor="#e3eaf1" />
          <stop offset="1" stopColor="#b9c8d8" />
        </linearGradient>
        <filter id={`${id}-wisp`} x="-10%" y="-15%" width="120%" height="130%">
          <feTurbulence type="fractalNoise" baseFrequency="0.09" numOctaves="3" seed={seed} result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="7" xChannelSelector="R" yChannelSelector="G" result="wispy" />
          <feGaussianBlur in="wispy" stdDeviation="0.9" />
        </filter>
        <filter id={`${id}-soft`} x="-20%" y="-20%" width="140%" height="140%">
          <feGaussianBlur stdDeviation="5" />
        </filter>
      </defs>

      {/* soft grey-blue shadow under the cloud */}
      <ellipse
        cx={width / 2}
        cy={height * 0.97}
        rx={width * 0.44}
        ry={height * 0.07}
        fill="#8fa3b8"
        opacity="0.28"
        filter={`url(#${id}-soft)`}
      />

      <g filter={`url(#${id}-wisp)`}>
        {/* a soft grey-blue rim, so the puffs stand out from a light page */}
        <g fill="#b3c2d3" opacity="0.75" filter={`url(#${id}-soft)`}>
          {puffs.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y + p.r * 0.12} r={p.r * 1.02} />
          ))}
        </g>
        {/* the body: every puff shares one top-to-bottom shade */}
        <g fill={`url(#${id}-shade)`}>
          <rect x={width * 0.1} y={height * 0.22} width={width * 0.8} height={height * 0.66} rx={height * 0.3} />
          {puffs.map((p, i) => (
            <circle key={i} cx={p.x} cy={p.y} r={p.r} />
          ))}
        </g>
        {/* lit tops of the puffs, so the creases between them read as shade */}
        <g fill="#ffffff" opacity="0.85" filter={`url(#${id}-soft)`}>
          {puffs
            .filter((p) => p.y < height * 0.7)
            .map((p, i) => (
              <circle key={i} cx={p.x - p.r * 0.15} cy={p.y - p.r * 0.25} r={p.r * 0.6} />
            ))}
          <ellipse cx={width / 2} cy={height * 0.46} rx={width * 0.33} ry={height * 0.24} />
        </g>
      </g>
    </svg>
  );
}

type Puff = { x: number; y: number; r: number };

/** Puffs around an oval: big round ones on top, smaller ones on a flatter bottom. */
function makePuffs(w: number, h: number, seed: number): Puff[] {
  let s = seed * 9301 + 49297;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const puffs: Puff[] = [];
  const cx = w / 2;
  const cy = h * 0.52;
  const base = Math.min(w, h);
  const count = Math.max(12, Math.round(w / (base * 0.22)));
  for (let i = 0; i < count; i++) {
    const t = (i / count) * Math.PI * 2 + rand() * 0.15;
    const top = Math.sin(t) < 0; // SVG y grows downward
    const r = top ? base * (0.2 + rand() * 0.14) : base * (0.13 + rand() * 0.07);
    const rx = w / 2 - r * 0.95;
    const ry = top ? h * 0.52 - r : h * 0.4 - r * 0.7;
    let y = cy + Math.sin(t) * ry;
    if (!top) y = Math.min(y, h - r); // flatter bottom
    puffs.push({ x: cx + Math.cos(t) * rx, y, r });
  }
  // a few extra puffs crowning the top
  for (let i = 0; i < 3; i++) {
    const x = w * (0.32 + i * 0.18 + (rand() - 0.5) * 0.06);
    const r = base * (0.26 + rand() * 0.08);
    puffs.push({ x, y: r * 0.95, r });
  }
  return puffs;
}
