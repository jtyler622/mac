"use client";

/** Tap 1 to 5 hearts; tapping the same one again clears it. */
export default function HeartPicker({ hearts, onPick }: { hearts: number | null; onPick: (n: number) => void }) {
  return (
    <div className={`heart-picker ${hearts ? "rated" : "empty"}`} role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={hearts === n}
          aria-label={`${n} heart${n > 1 ? "s" : ""}`}
          className={hearts !== null && n <= hearts ? "on" : "off"}
          onClick={() => onPick(n)}
        >
          {hearts !== null && n <= hearts ? "♥" : "♡"}
        </button>
      ))}
    </div>
  );
}
