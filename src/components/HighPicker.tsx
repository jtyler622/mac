import { HIGH_LEVELS } from "@/lib/high";
import Joint from "./Joint";

/** The 1 to 4 joints of "How High Are You?", on the Feed and in "How do you feel?". onPick gets the tapped level, also when it's already picked. */
export default function HighPicker({ level, onPick, disabled = false, labelledBy }: {
  level: number | null;
  onPick: (level: number) => void;
  disabled?: boolean;
  labelledBy: string;
}) {
  return (
    <div className="how-high-joints" role="radiogroup" aria-labelledby={labelledBy}>
      {HIGH_LEVELS.map((h) => {
        const on = level !== null && h.level <= level;
        const picked = level === h.level;
        return (
          <button
            key={h.level}
            type="button"
            role="radio"
            aria-checked={picked}
            className={`how-high-pick${on ? " on" : ""}${picked ? " picked" : ""}`}
            disabled={disabled}
            onClick={() => onPick(h.level)}
            title={picked ? "Tap again to clear" : undefined}
          >
            <span className="how-high-icons" aria-hidden="true">
              {Array.from({ length: h.level }, (_, i) => <Joint key={i} lit={on} size={h.level > 2 ? 24 : 30} />)}
            </span>
            <span className="how-high-label">{h.label}</span>
          </button>
        );
      })}
    </div>
  );
}
