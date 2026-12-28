/**
 * A thin, streaky cirrus cloud (JT's sky photo, 2026-12-28), for logs that are only a strain name.
 * White streaks fan out from a tail at one top corner to a tail at the opposite bottom corner, over a
 * soft patch of blue sky so they show up on the cream page. It fills its parent (which needs
 * position: relative) and simply stretches with it.
 */
const W = 400;
const H = 160;

export default function WispCloud({ id, seed = 0, className = "" }: { id: string; seed?: number; className?: string }) {
  const { fine, wide } = drawStreaks(seed);
  return (
    <svg className={`fluffy-cloud ${className}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <filter id={`${id}-sky`} x="-30%" y="-40%" width="160%" height="180%">
          <feGaussianBlur stdDeviation="15" />
        </filter>
        <filter id={`${id}-haze`} x="-20%" y="-30%" width="140%" height="160%">
          <feGaussianBlur stdDeviation="9" />
        </filter>
        {/* noise stretched along the streaks combs them into hairs */}
        <filter id={`${id}-comb`} x="-10%" y="-20%" width="120%" height="140%">
          <feTurbulence type="fractalNoise" baseFrequency="0.012 0.07" numOctaves="4" seed={seed % 97} result="noise" />
          <feDisplacementMap in="SourceGraphic" in2="noise" scale="20" xChannelSelector="R" yChannelSelector="G" result="combed" />
          <feGaussianBlur in="combed" stdDeviation="0.7" />
        </filter>
      </defs>
      <g transform={seed % 2 ? `translate(${W} 0) scale(-1 1)` : undefined}>
        <ellipse cx="200" cy="82" rx="178" ry="56" transform="rotate(7 200 82)" fill="#5f9fe0" opacity="0.6" filter={`url(#${id}-sky)`} />
        <path d={wide} fill="#ffffff" opacity="0.5" filter={`url(#${id}-haze)`} />
        <path d={fine} fill="#ffffff" opacity="0.85" filter={`url(#${id}-comb)`} />
        {/* the thick middle, where the words go */}
        <ellipse cx="200" cy="82" rx="112" ry="34" fill="#ffffff" opacity="0.72" filter={`url(#${id}-haze)`} />
      </g>
    </svg>
  );
}

/** Long, thin slivers that share two tails and spread apart in the middle. Rounded, so server and browser match. */
function drawStreaks(seed: number) {
  let s = 1709 + (seed % 1000) * 613;
  const rand = () => {
    s = (s * 9301 + 49297) % 233280;
    return s / 233280;
  };
  const sliver = (from: number, to: number, spread: number, thick: number) => {
    const top: string[] = [];
    const bottom: string[] = [];
    for (let i = 0; i <= 14; i++) {
      const u = from + ((to - from) * i) / 14;
      const x = 6 + u * (W - 12);
      const y = 24 + 108 * u ** 1.25 + spread * Math.sin(Math.PI * u) ** 1.4;
      const half = (thick / 2) * Math.sin((Math.PI * i) / 14);
      top.push(`${x.toFixed(1)} ${(y - half).toFixed(1)}`);
      bottom.unshift(`${x.toFixed(1)} ${(y + half).toFixed(1)}`);
    }
    return `M${[...top, ...bottom].join("L")}Z`;
  };
  let fine = "";
  for (let i = 0; i < 34; i++) {
    const from = rand() * 0.45;
    fine += sliver(from, Math.min(1, from + 0.4 + rand() * 0.6), (rand() - 0.5) * 118, 2 + rand() * 6);
  }
  const wide = sliver(0, 1, 0, 34) + sliver(0.1, 0.85, -26, 30) + sliver(0.2, 0.95, 24, 28);
  return { fine, wide };
}
