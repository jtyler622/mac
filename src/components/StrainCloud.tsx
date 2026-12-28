import { useId, type ReactNode } from "react";
import Link from "next/link";
import Hearts from "@/components/Hearts";
import CloudOpener from "@/components/CloudOpener";
import FavoriteStar from "@/components/FavoriteStar";
import { terpeneColor } from "@/lib/colors";
import { activityLabel } from "@/lib/activities";
import { showLooseDate } from "@/lib/loose-date";
import FluffyCloud from "./FluffyCloud";
import { SITE_DOMAIN } from "@/lib/site";
import type { CloudSize } from "@/lib/cloud-size";
import type { StrainLook } from "@/lib/cloud-look";
import PhotoCloud from "./PhotoCloud";
import IconCloud from "./IconCloud";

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
  /** Who logged it (Feed): their avatar and @, right above the strain name (JT, 2026-12-28). */
  who?: ReactNode;
  /** Goes in the top left instead of the dispensary, e.g. who recommended a strain to try. */
  top?: ReactNode;
  /** The small star beside the name: is this strain one of the viewer's favorites? Hearts are only the rating. */
  favorite?: { strainId: number; on: boolean; signedIn?: boolean };
  /** Drawn in the list instead of the usual small cloud; it needs its own [data-open] button. */
  children?: ReactNode;
  /** Small controls, e.g. Edit. Shown when the cloud is opened. */
  actions?: ReactNode;
  /** The Joint Point button, shown at the cloud's bottom right. */
  footer?: ReactNode;
  /** Terpene names in the viewer's Terpene Profile; these glow. */
  matching?: string[];
  /** In a list that shrinks as it grows (CloudGrid): how much this cloud shows. */
  size?: CloudSize;
  /** Its shape and size in a list (lib/cloud-look). The opened cloud keeps the roomy round one. */
  look?: StrainLook;
  /** Varies the drawing, so two clouds of one shape still differ. */
  seed?: number;
  /** A block shown in the opened cloud and at size a, e.g. a suggested dispo. */
  extra?: ReactNode;
  /** The short version of `extra` for the smaller sizes; c and d show just a pin. */
  hint?: string;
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
      {props.children ?? <CloudBody {...props} view="compact" />}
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

/** What each list size shows (JT's sketch): a everything, b terpenes and feelings, c terpenes, d just the name and hearts. */
function sizePlan(d: StrainCloudData, size: CloudSize) {
  if (size === "a") return everything(d);
  return { terps: size === "b" ? 3 : size === "c" ? 2 : 0, feelings: size === "b" ? 3 : 0, smells: 0, activities: 0, dense: false };
}

/** "Beta-Caryophyllene" becomes "β-Caryophyllene", so it fits a small cloud. */
const shortTerpene = (name: string) => name.replace(/^Alpha-/, "α-").replace(/^Beta-/, "β-");

const everything = (d: StrainCloudData) => ({
  terps: d.terpenes.length,
  feelings: d.effects.length,
  smells: d.smells.length,
  activities: d.activities.length,
  dense: false,
});

function CloudBody({ data, who, top, favorite, actions, footer, matching = [], size, look, seed, extra, hint, view }: Props & { view: "compact" | "full" }) {
  const full = view === "full";
  const plan = full ? everything(data) : size ? sizePlan(data, size) : compactPlan(data);
  // Sizes b, c and d leave out the shop, date, brand and note; c and d leave out the bottom row too.
  const small = !full && size !== undefined && size !== "a";
  const tiny = small && size !== "b";
  const where = [data.dispensaryName, [data.city, data.state].filter(Boolean).join(", ")].filter(Boolean);
  const terps = data.terpenes.slice(0, plan.terps);
  const effects = data.effects.slice(0, plan.feelings);
  const smells = data.smells.slice(0, plan.smells);
  const activities = data.activities.slice(0, plan.activities);
  const hidden =
    data.terpenes.length - terps.length + data.effects.length - effects.length + data.smells.length - smells.length +
    data.activities.length - activities.length;
  const dateText = showLooseDate(data.loggedOn, data.loggedWhen);

  // Small, right after the strain name (JT, 2026-12-28). In the two smallest sizes it's too small to
  // tap safely, so it only shows there, as part of the name, and changes in the opened cloud.
  const smallStar = tiny && favorite && (
    <span className={`fav-star in-cloud still${favorite.on ? " on" : ""}`} role="img" aria-label={favorite.on ? "One of your favorites" : "Not a favorite"}>
      {favorite.on ? "★" : "☆"}
    </span>
  );
  const star = !tiny && favorite && (
    <FavoriteStar inCloud strainId={favorite.strainId} strainName={data.strainName} starred={favorite.on} signedIn={favorite.signedIn} />
  );

  return (
    <article className={`strain-cloud ${!full && size ? `sc-sized sc-size-${size}` : `sc-${view}`}${plan.dense ? " dense" : ""}${!full && look ? ` look-${look.shape} fit-${look.size}` : ""}`}>
      <CloudOutline shape={full ? undefined : look?.shape} seed={seed} />
      <div className="sc-body">
        {!small && (
          <div className="sc-corners">
            <div className="sc-where">
              {top ??
                (where.length > 0 ? where.map((w, i) => <span key={i}>{w}</span>) : null)}
            </div>
            <p className="sc-date">{full && data.loggedOn ? `Logged ${dateText}` : dateText}</p>
          </div>
        )}
        <div className="sc-head">
          {data.hearts ? <Hearts value={data.hearts} /> : null}
          {who}
          <div className="sc-title">
            <h3 className="sc-name">
              {full ? (
                data.strainName
              ) : (
                // Opens the full cloud; a real button so keyboard and screen reader users can open it too.
                <button type="button" className="sc-name-open" data-open aria-haspopup="dialog">
                  {data.strainName}{smallStar && <> {smallStar}</>}
                </button>
              )}
            </h3>
            {star}
          </div>
          {!small && data.brand && <p className="sc-brand">by {data.brand}</p>}
          {(full || size === "a") && data.type && <span className={`type type-${data.type}`}>{TYPE_LABELS[data.type] ?? data.type}</span>}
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
                  {small ? <><span aria-hidden="true">{shortTerpene(t.name)}</span><span className="sr-only">{t.name}</span></> : t.name}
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
        {!small && extra}
        {small && hint && (
          <p className="sc-hint">
            <span aria-hidden="true">📍</span> <span className={tiny ? "sr-only" : undefined}>{hint}</span>
          </p>
        )}
        {!small && data.notes && (
          <Section full={full} title="Notes">
            <p className="sc-quote">“{withMentions(data.notes)}”</p>
          </Section>
        )}
        {!full && !size && hidden > 0 && <p className="sc-more-hint">+{hidden} more inside</p>}
        </div>
        {full && actions && <div className="sc-actions">{actions}</div>}
        {!tiny && (
          <div className="sc-bottom">
            {/* Watermark, so a screenshot of this cloud leads people back to the site (JT). */}
            <span className="sc-mark" aria-hidden="true">☁ {SITE_DOMAIN}</span>
            {/* Joint Point: bottom right of the cloud (JT). */}
            {footer && <div className="sc-jp">{footer}</div>}
          </div>
        )}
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

/** The cloud itself: the round, fluffy one, one of the two from JT's sky photos, or the small icon one. */
function CloudOutline({ shape, seed }: { shape?: StrainLook["shape"]; seed?: number }) {
  const id = useId().replace(/[^a-zA-Z0-9]/g, "");
  if (shape === "icon") return <IconCloud className="sc-outline" id={id} />;
  if (shape === "drift" || shape === "mound") return <PhotoCloud className="sc-outline" shape={shape} seed={(seed ?? 0) % 1000} />;
  return <FluffyCloud className="sc-outline" width={400} height={340} />;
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
