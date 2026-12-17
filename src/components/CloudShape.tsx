/** A soft cloud outline that stretches to fill its parent (the parent needs position: relative). */
export default function CloudShape({ className = "" }: { className?: string }) {
  return (
    <svg className={`cloud-shape ${className}`} viewBox="0 0 200 140" preserveAspectRatio="none" aria-hidden="true">
      <path d="M34 128 C12 128 4 108 14 94 C0 82 6 56 26 54 C24 30 48 16 68 26 C76 8 104 2 120 18 C136 4 166 10 170 34 C192 36 200 60 188 74 C200 90 192 116 170 118 C164 136 140 140 126 130 C114 142 88 142 76 132 C64 140 42 138 34 128 Z" />
    </svg>
  );
}
