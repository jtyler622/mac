/** A little joint. Grey until lit: then it glows at the tip with a green outline (420 Hub doc). */
export default function Joint({ lit, size = 34 }: { lit: boolean; size?: number }) {
  return (
    <svg className={`joint ${lit ? "lit" : ""}`} viewBox="0 0 60 20" width={size} height={(size * 20) / 60} aria-hidden="true">
      {/* body: a cone, wider at the lit end */}
      <path className="joint-body" d="M6 8.5 L44 5 Q47 5 47 10 Q47 15 44 15 L6 11.5 Q4 10 6 8.5 Z" />
      {/* filter / crutch */}
      <path className="joint-tip" d="M2 8.6 L8 8.2 L8 11.8 L2 11.4 Q0.8 10 2 8.6 Z" />
      {/* ember */}
      <ellipse className="joint-ember" cx="48.5" cy="10" rx="3.2" ry="4.6" />
      {lit && <path className="joint-smoke" d="M52 6 q4 -3 2 -6 M55 9 q5 -2 4 -7" />}
    </svg>
  );
}
