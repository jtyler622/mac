/** The Joint Point icon: a small joint (JT 2026-12-27, was a thumbs up). Unlit until you give one, then the tip glows. */
export default function JointIcon({ lit = true, big = false }: { lit?: boolean; big?: boolean }) {
  return (
    <svg className={`jp-icon${lit ? " lit" : ""}${big ? " big" : ""}`} viewBox="0 0 24 24" aria-hidden="true">
      <g transform="rotate(-38 12 14)">
        <path className="jp-paper" d="M4 12.4 L18.5 10.6 Q20.2 14 18.5 17.4 L4 15.6 Z" />
        <path className="jp-filter" d="M-1 12.8 L4 12.4 L4 15.6 L-1 15.2 Z" />
        {lit
          ? <path className="jp-ember" d="M18.5 10.6 Q23.6 11 23.6 14 Q23.6 17 18.5 17.4 Q20.2 14 18.5 10.6 Z" />
          : <path className="jp-twist" d="M18.9 12.6 L23 14 L18.9 15.4" />}
      </g>
      {lit && <path className="jp-smoke" d="M17.6 4.6 q-2 -1.6 -0.2 -3.8" />}
    </svg>
  );
}
