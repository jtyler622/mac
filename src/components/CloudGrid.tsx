import type { ReactNode } from "react";
import type { CloudSize } from "@/lib/cloud-size";
import { SITE_DOMAIN } from "@/lib/site";
import "./cloud-sizes.css";

/**
 * A list of strain clouds at one of the four sizes. Each child is an <li>.
 * The small sizes have no room for the watermark, so it sits once under the list (two per row: on phones only).
 */
export default function CloudGrid({ size, label, children }: { size: CloudSize; label: string; children: ReactNode }) {
  return (
    <>
      <ul className={`clouds clouds-${size}`} aria-label={label}>{children}</ul>
      {size !== "a" && <p className={`clouds-mark${size === "b" ? " phones" : ""}`} aria-hidden="true">☁ {SITE_DOMAIN}</p>}
    </>
  );
}
