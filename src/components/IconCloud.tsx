/**
 * A small, simple cloud with the same outline as the site's icon (src/app/icon.svg), for strain-only
 * and other short logs (JT, 2026-12-28). White with the same blue-grey shade as the bigger clouds.
 * It fills its parent (which needs position: relative).
 */
function Shape() {
  return (
    <>
      <circle cx="16" cy="43" r="14" vectorEffect="non-scaling-stroke" />
      <circle cx="28.5" cy="26" r="18" vectorEffect="non-scaling-stroke" />
      <circle cx="46.5" cy="32" r="12.5" vectorEffect="non-scaling-stroke" />
      <circle cx="48.5" cy="43.5" r="13.5" vectorEffect="non-scaling-stroke" />
      <path d="M16 28h32v29H16z" vectorEffect="non-scaling-stroke" />
    </>
  );
}

export default function IconCloud({ id, className = "" }: { id: string; className?: string }) {
  return (
    <svg className={`fluffy-cloud ${className}`} viewBox="1 7 62 51" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-shade`} gradientUnits="userSpaceOnUse" x1="0" y1="8" x2="0" y2="57">
          <stop offset="0.72" stopColor="#ffffff" />
          <stop offset="1" stopColor="#cbd8e5" />
        </linearGradient>
      </defs>
      {/* the outline sits behind the fill, so no lines show inside the cloud */}
      <g fill="#8296ab" stroke="#8296ab" strokeWidth="4" strokeLinejoin="round"><Shape /></g>
      <g fill={`url(#${id}-shade)`}><Shape /></g>
    </svg>
  );
}
