import Joint from "./Joint";
import { highLabel } from "@/lib/high";

/** "CoolGuy420 🚬🚬 Stoned": the joints someone picked today, next to their username. */
export default function HighBadge({ level }: { level: number | null | undefined }) {
  const label = highLabel(level);
  if (!label || !level) return null;
  return (
    <span className="high-badge" title={`How high: ${label}`}>
      <span className="high-badge-joints" aria-hidden="true">
        {Array.from({ length: level }, (_, i) => <Joint key={i} lit size={18} />)}
      </span>
      <span className="high-badge-label">
        <span className="sr-only">How high: </span>
        {label}
      </span>
    </span>
  );
}
