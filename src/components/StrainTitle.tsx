import type { ReactNode } from "react";
import "./strain-cloud.css";

/**
 * A strain's name, centered, with the star touching its last word (JT, 2026-12-28). The star takes no
 * width, so it never pushes the name off center or drops to a line of its own.
 * With `opens`, a button covers the name and opens the whole post, for keyboard and screen reader users.
 */
export default function StrainTitle({ name, star, opens = false, heading: Heading = "h3" }: { name: string; star?: ReactNode; opens?: boolean; heading?: "h3" | "p" }) {
  const cut = name.lastIndexOf(" ") + 1;
  return (
    <div className="sc-title">
      <Heading className="sc-name">{name.slice(0, cut)}<span className="sc-name-end">{name.slice(cut)}{star && <span className="sc-star">{star}</span>}</span></Heading>
      {opens && <button type="button" className="sc-name-open" data-open aria-haspopup="dialog" aria-label={`${name}: open the whole post`} />}
    </div>
  );
}
