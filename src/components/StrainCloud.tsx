import type { ReactNode } from "react";
import Link from "next/link";
import Hearts from "@/components/Hearts";
import CloudOpener from "@/components/CloudOpener";
import { terpeneColor } from "@/lib/colors";
import { activityLabel } from "@/lib/activities";
import { showLooseDate } from "@/lib/loose-date";
import { SITE_DOMAIN } from "@/lib/site";

export type CloudTerpene = { name: string; color: string | null; percent: number | null };
export type StrainCloudData = {
  strainName: string;
  brand: string | null;
  dispensaryName: string | null;
  city: string | null;
  state: string | null;
  loggedOn: string;
  /** A loose date as typed ("summer '97"), shown instead of loggedOn. */
  loggedWhen?: string | null;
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

/** 8/2/25 style (month/day/year). */
export function cloudDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return `${m}/${d}/${String(y).slice(-2)}`;
}

/** Light tint of a terpene color for its cloud oval. */
function tint(hex: string) {
  return `color-mix(in srgb, ${hex} 22%, white)`;
}

type Props = {
  data: StrainCloudData;
  /** Who logged it (Feed): shown in the cloud's top left. */
  top?: ReactNode;
  /** Small controls, e.g. ★ and Edit. Shown when the cloud is opened. */
  actions?: ReactNode;
  /** The Joint Point button, shown at the cloud's bottom right. */
  footer?: ReactNode;
  /** Terpene names in the viewer's Terpene Profile; these glow. */
  matching?: string[];
};

/**
 * One strain entry drawn as a cloud (JT's sketch). Two views (JT, 2026-12-18):
 * - compact: a fixed-size cloud for the Feed and Journal. The more that's filled
 *   in, the smaller things get and the less is shown: smells go first, then
 *   activities, so feelings, terpenes and the notes stay.
 * - full: click (or press the strain name) to open the cloud over the whole
 *   screen with everything in it.
 */
export default function StrainCloud(props: Props) {
  return (
    <CloudOpener label={props.data.strainName} full={<CloudBody {...props} view="full" />}>
      <CloudBody {...props} view="compact" />
    </CloudOpener>
  );
}

/** How much to show in the compact cloud, so it never grows past its fixed size. */
function compactPlan(d: StrainCloudData) {
  const notes = d.notes?.trim().length ?? 0;
  const terps = Math.min(d.terpenes.length, 3);
  // Rough "lines of stuff" in the cloud: notes count most, then feelings.
  const load = terps / 3 + Math.min(d.effects.length, 6) / 3 + Math.min(notes, 200) / 70 + (d.brand ? 0.3 : 0);
  const feelings = notes > 90 ? 3 : notes > 0 ? 4 : 6;
  const roomLeft = 3.4 - load;
  const smells = roomLeft > 1.2 ? 3 : roomLeft > 0.6 ? 2 : 0;
  const activities = smells > 0 && roomLeft > 1.6 ? 2 : 0;
  return { terps, feelings, smells, activities, dense: load > 2.6 };
}

function CloudBody({ data, top, actions, footer, matching = [], view }: Props & { view: "compact" | "full" }) {
  const full = view === "full";
  const plan = full
    ? { terps: data.terpenes.length, feelings: data.effects.length, smells: data.smells.length, activities: data.activities.length, dense: false }
    : compactPlan(data);
  const where = [data.dispensaryName, [data.city, data.state].filter(Boolean).join(", ")].filter(Boolean);
  const terps = data.terpenes.slice(0, plan.terps);
  const effects = data.effects.slice(0, plan.feelings);
  const smells = data.smells.slice(0, plan.smells);
  const activities = data.activities.slice(0, plan.activities);
  const hidden =
    data.terpenes.length - terps.length + data.effects.length - effects.length + data.smells.length - smells.length +
    data.activities.length - activities.length;
  const dateText = showLooseDate(data.loggedOn, data.loggedWhen);

  return (
    <article className={`strain-cloud sc-${view}${plan.dense ? " dense" : ""}`}>
      <CloudOutline />
      <div className="sc-body">
        <div className="sc-corners">
          <div className="sc-where">
            {top ??
              (where.length > 0 ? where.map((w, i) => <span key={i}>{w}</span>) : null)}
          </div>
          <p className="sc-date">{dateText}</p>
        </div>
        <div className="sc-head">
          {data.hearts ? <Hearts value={data.hearts} /> : null}
          <h3 className="sc-name">
            {full ? (
              data.strainName
            ) : (
              // Opens the full cloud; a real button so keyboard and screen reader users can open it too.
              <button type="button" className="sc-name-open" data-open aria-haspopup="dialog">
                {data.strainName}
              </button>
            )}
          </h3>
          {(data.brand || (top && where.length > 0)) && (
            <p className="sc-brand">
              {data.brand && <>by {data.brand}</>}
              {top && where.length > 0 && <span className="sc-from"> · {where.join(", ")}</span>}
            </p>
          )}
          {full && data.type && <span className={`type type-${data.type}`}>{TYPE_LABELS[data.type] ?? data.type}</span>}
        </div>
        <div className="sc-main">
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
          </ul>
        )}
        {effects.length > 0 && (
          <Section full={full} title="Feelings">
            <ul className="sc-puffs" aria-label="Feelings">
              {effects.map((e) => <li key={e} className="sc-puff">{e}</li>)}
            </ul>
          </Section>
        )}
        {smells.length > 0 && (
          <Section full={full} title="Smells">
            <ul className="sc-puffs sc-smells" aria-label="Smells">
              {smells.map((s) => <li key={s} className="sc-puff">👃 {s}</li>)}
            </ul>
          </Section>
        )}
        {activities.length > 0 && (
          <Section full={full} title="Activities">
            <ul className="sc-puffs sc-acts" aria-label="Activities">
              {activities.map((a) => <li key={a} className="sc-puff">{activityLabel(a)}</li>)}
            </ul>
          </Section>
        )}
        {data.notes && <p className="sc-quote">“{withMentions(data.notes)}”</p>}
        {!full && hidden > 0 && <p className="sc-more-hint">+{hidden} more inside</p>}
        </div>
        {full && actions && <div className="sc-actions">{actions}</div>}
        <div className="sc-bottom">
          {/* Watermark, so a screenshot of this cloud leads people back to the site (JT). */}
          <span className="sc-mark" aria-hidden="true">☁ {SITE_DOMAIN}</span>
          {/* Joint Point: bottom right of the cloud (JT). */}
          {footer && <div className="sc-jp">{footer}</div>}
        </div>
      </div>
    </article>
  );
}

function Section({ full, title, children }: { full: boolean; title: string; children: ReactNode }) {
  if (!full) return <>{children}</>;
  return (
    <section className="sc-section">
      <h4>{title}</h4>
      {children}
    </section>
  );
}

/**
 * The cloud itself: one outlined cumulus shape, big puffs on top and small ones
 * along the bottom, no lines inside. Two drawings, picked by the cloud's shape
 * (wide on desktop, tall for a phone's full screen).
 */
function CloudOutline() {
  return (
    <>
      <svg className="sc-outline sc-outline-wide" viewBox="0 0 400 320" preserveAspectRatio="none" aria-hidden="true">
        <path d="M56 300 C22 302 4 272 16 248 C-2 230 2 188 32 180 C10 150 28 104 68 104 C62 66 102 44 136 60 C148 20 200 6 228 38 C256 10 312 22 318 66 C352 60 384 90 372 122 C400 136 400 180 376 194 C400 216 392 268 352 272 C344 300 308 310 286 298 C264 312 226 312 208 300 C188 312 150 312 134 300 C112 312 78 310 56 300 Z" />
      </svg>
      <svg className="sc-outline sc-outline-tall" viewBox="0 0 300 420" preserveAspectRatio="none" aria-hidden="true">
        <path d="M50 400 C18 402 4 376 14 354 C-4 334 2 296 26 288 C2 262 4 222 30 210 C4 186 10 140 44 132 C36 96 68 70 100 80 C108 40 150 22 178 46 C206 22 254 34 258 76 C290 76 308 110 292 138 C304 156 302 196 284 210 C304 230 304 270 282 286 C302 306 298 354 266 362 C262 392 230 408 206 396 C188 412 154 412 138 400 C120 412 84 410 50 400 Z" />
      </svg>
    </>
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
