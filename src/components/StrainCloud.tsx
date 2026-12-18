import type { ReactNode } from "react";
import Link from "next/link";
import Hearts from "@/components/Hearts";
import { terpeneColor } from "@/lib/colors";
import { activityLabel } from "@/lib/activities";
import { SITE_DOMAIN } from "@/lib/site";

export type CloudTerpene = { name: string; color: string | null; percent: number | null };
export type StrainCloudData = {
  strainName: string;
  brand: string | null;
  dispensaryName: string | null;
  city: string | null;
  state: string | null;
  loggedOn: string;
  type: string | null;
  hearts: number | null;
  notes: string | null;
  /** Highest percent first. */
  terpenes: CloudTerpene[];
  effects: string[];
  smells: string[];
  activities: string[];
};

const TYPE_LABELS: Record<string, string> = { indica: "Indica", sativa: "Sativa", hybrid: "Hybrid" };
const SHOWN_TERPENES = 4;

/** 8/2/25 style (month/day/year). */
export function cloudDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${m}/${d}/${String(y).slice(-2)}`;
}

/** Light tint of a terpene color for its cloud oval. */
function tint(hex: string) {
  return `color-mix(in srgb, ${hex} 22%, white)`;
}

/**
 * One strain entry drawn as a cloud (JT's sketch): where you got it top left,
 * date top right, hearts then the strain name big in the middle, the brand small
 * underneath, then terpene clouds, feelings, smells, activities and the quote.
 */
export default function StrainCloud({
  data,
  top,
  actions,
  footer,
  matching = [],
}: {
  data: StrainCloudData;
  /** Shown above the cloud content, e.g. who logged it in the Feed. */
  top?: ReactNode;
  /** Small controls in the cloud's corner, e.g. ★ and Edit. */
  actions?: ReactNode;
  /** The Joint Point button, shown at the cloud's bottom right. */
  footer?: ReactNode;
  /** Terpene names in the viewer's Terpene Profile; these glow. */
  matching?: string[];
}) {
  const where = [data.dispensaryName, [data.city, data.state].filter(Boolean).join(", ")].filter(Boolean);
  const terps = data.terpenes.slice(0, SHOWN_TERPENES);
  const more = data.terpenes.length - terps.length;
  return (
    <article className="strain-cloud has-jp">
      <span className="sc-shape" aria-hidden="true" />
      {top}
      <div className="sc-corners">
        <p className="sc-where">
          {where.length > 0 ? where.map((w, i) => <span key={i}>{w}</span>) : <span className="muted">&nbsp;</span>}
        </p>
        <p className="sc-date">{cloudDate(data.loggedOn)}</p>
      </div>
      <div className="sc-head">
        {data.hearts ? <Hearts value={data.hearts} /> : null}
        <h3 className="sc-name">{data.strainName}</h3>
        {data.brand && <p className="sc-brand">by {data.brand}</p>}
        {data.type && <span className={`type type-${data.type}`}>{TYPE_LABELS[data.type] ?? data.type}</span>}
      </div>
      {terps.length > 0 && (
        <ul className="sc-terps" aria-label="Terpenes">
          {terps.map((t) => {
            const c = terpeneColor(t.color);
            return (
              <li
                key={t.name}
                className={`sc-terp ${matching.includes(t.name) ? "glow" : ""}`}
                style={{ "--terp": c, background: tint(c), borderColor: c } as React.CSSProperties}
                title={matching.includes(t.name) ? "In your Terpene Profile" : undefined}
              >
                <span className="dot" style={{ background: c }} aria-hidden="true" />
                {t.name}
                {t.percent != null && <small>{Number(t.percent)}%</small>}
              </li>
            );
          })}
          {more > 0 && <li className="sc-more">+{more}</li>}
        </ul>
      )}
      {data.effects.length > 0 && (
        <ul className="sc-puffs" aria-label="Feelings">
          {data.effects.map((e) => <li key={e} className="sc-puff">{e}</li>)}
        </ul>
      )}
      {data.smells.length > 0 && (
        <ul className="sc-puffs sc-smells" aria-label="Smells">
          {data.smells.map((s) => <li key={s} className="sc-puff">👃 {s}</li>)}
        </ul>
      )}
      {data.activities.length > 0 && (
        <ul className="sc-puffs sc-acts" aria-label="Activities">
          {data.activities.map((a) => <li key={a} className="sc-puff">{activityLabel(a)}</li>)}
        </ul>
      )}
      {data.notes && <p className="sc-quote">“{withMentions(data.notes)}”</p>}
      {actions && (
        <div className="sc-foot">
          <span className="sc-actions">{actions}</span>
        </div>
      )}
      {/* Joint Point: bottom right of the cloud, tucked in from the edge (JT). */}
      {footer && <div className="sc-jp">{footer}</div>}
      {/* Watermark, so a screenshot of this cloud leads people back to the site (JT). */}
      <span className="sc-mark" aria-hidden="true">☁ {SITE_DOMAIN}</span>
    </article>
  );
}

/** Turns "@username" in a note into a link to that profile. */
function withMentions(text: string): ReactNode[] {
  return text.split(/(@[A-Za-z0-9_.]{3,24})/g).map((part, i) => {
    if (i % 2 === 0) return part;
    const handle = part.slice(1).replace(/\.+$/, "");
    const rest = part.slice(1 + handle.length);
    return (
      <span key={i}>
        <Link href={`/u/${handle}`} className="mention">@{handle}</Link>
        {rest}
      </span>
    );
  });
}
