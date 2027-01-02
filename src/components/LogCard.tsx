import type { ReactNode } from "react";
import Link from "next/link";
import StrainCloud, { type CloudNote } from "@/components/StrainCloud";
import JointPointButton from "@/components/JointPointButton";
import type { CloudSize } from "@/lib/cloud-size";
import type { StrainLook } from "@/lib/cloud-look";
import "./cloud-sizes.css";
import HighBadge from "@/components/HighBadge";

export type LogCardData = {
  log_id: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  strain_id: number;
  strain_name: string;
  logged_on: string;
  /** Loose date as typed ("summer '97"); missing until the loose-dates SQL has run. */
  logged_when?: string | null;
  /** "How High Are You?" level (1-4) set in the last 24 hours; missing until the how-high SQL has run. */
  high_level?: number | null;
  type: string | null;
  brand: string | null;
  dispensary_name: string | null;
  dispensary_city: string | null;
  dispensary_state: string | null;
  hearts: number | null;
  notes: string | null;
  smells: string[];
  terpenes: string[];
  effects: string[];
  activities: string[];
  joint_points: number;
  /** The viewer's own buddy liked it (counted in joint_points). Everyone else sees an ordinary point. Missing until supabase-m23 has run. */
  dougy?: boolean;
  given_by_me: boolean;
  /** Added by the strain-clouds SQL; missing until it has run. */
  terpene_details?: { name: string; color: string | null; percent: number | null }[];
};

export function formatShortDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export function Face({ path, name, size }: { path: string | null; name: string; size: number }) {
  return path ? (
    // eslint-disable-next-line @next/next/no-img-element -- small local SVGs
    <img className="circle-avatar" src={path} alt="" width={size} height={size} />
  ) : (
    <span className="circle-avatar letter" style={{ width: size, height: size }} aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
  );
}

/** Who posted a strain: avatar and @. The opened cloud adds their name and a bigger avatar. */
export function PostedBy({ log, myId, showHigh = false }: { log: LogCardData; myId: string | null; showHigh?: boolean }) {
  return (
    <div className="sc-who">
      <Link href={log.user_id === myId ? "/profile" : `/u/${log.username}`}>
        <Face path={log.avatar_path} name={log.display_name} size={24} />
        <span className="sr-only">Posted by </span>
        <span className="sc-who-text">
          <strong className="sc-who-name">{log.display_name} </strong>
          <span className="sc-who-at">@{log.username}</span>
        </span>
      </Link>
      {showHigh && <HighBadge level={log.high_level} />}
    </div>
  );
}

type Props = {
  log: LogCardData;
  matching?: string[];
  myId: string | null;
  /** Strain ids the viewer starred. */
  favorites: number[];
  showHigh?: boolean;
  size: CloudSize;
  look?: StrainLook;
  /** Why it's in the list (Discover); see StrainCloud. */
  note?: CloudNote;
  /** Another button beside the joint (Discover's "+≡"). */
  button?: ReactNode;
};

/** A strain log as shown in the Feed, Discover and My Circle: who logged it, then the strain cloud. */
export default function LogCard({ log, matching = [], myId, favorites, showHigh = false, size, look, note, button }: Props) {
  const terpenes = log.terpene_details ?? log.terpenes.map((name) => ({ name, color: null, percent: null }));
  return (
    <StrainCloud
      matching={matching}
      size={size}
      look={look}
      seed={log.log_id}
      favorite={{ strainId: log.strain_id, on: favorites.includes(log.strain_id), signedIn: myId !== null }}
      who={<PostedBy log={log} myId={myId} showHigh={showHigh} />}
      whoTiny={<p className="sc-who-tiny"><span className="sr-only">Posted by </span>@{log.username}</p>}
      note={note}
      data={{
        strainName: log.strain_name,
        brand: log.brand,
        dispensaryName: log.dispensary_name,
        city: log.dispensary_city,
        state: log.dispensary_state,
        loggedOn: log.logged_on,
        loggedWhen: log.logged_when ?? null,
        type: log.type,
        hearts: log.hearts,
        notes: log.notes,
        terpenes,
        effects: log.effects,
        smells: log.smells ?? [],
        activities: log.activities,
      }}
      footer={<><JointPointButton logId={log.log_id} count={log.joint_points} given={log.given_by_me} own={log.user_id === myId} dougy={log.dougy} />{button}</>}
    />
  );
}
