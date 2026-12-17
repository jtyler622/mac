import Link from "next/link";
import Hearts from "@/components/Hearts";
import JointPointButton from "@/components/JointPointButton";
import { activityLabel } from "@/lib/activities";

export type LogCardData = {
  log_id: number;
  user_id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
  strain_id: number;
  strain_name: string;
  logged_on: string;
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
  given_by_me: boolean;
};

const TYPE_LABELS: Record<string, string> = { indica: "Indica", sativa: "Sativa", hybrid: "Hybrid" };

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

/** A strain log as shown in the Feed and My Circle: who logged it first, then the strain and everything entered. */
export default function LogCard({ log, matching = [], myId }: { log: LogCardData; matching?: string[]; myId: string }) {
  const where = [log.dispensary_name, [log.dispensary_city, log.dispensary_state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
  return (
    <article className="card circle-log">
      <Link href={log.user_id === myId ? "/profile" : `/u/${log.username}`} className="circle-who">
        <Face path={log.avatar_path} name={log.display_name} size={56} />
        <span>
          <strong>{log.display_name}</strong>
          <span className="muted small">@{log.username} · {formatShortDate(log.logged_on)}</span>
        </span>
      </Link>
      <header>
        <h3>{log.strain_name}</h3>
        {log.type && <span className={`type type-${log.type}`}>{TYPE_LABELS[log.type] ?? log.type}</span>}
      </header>
      <Hearts value={log.hearts} />
      {log.brand && <p className="small">Brand: <strong>{log.brand}</strong></p>}
      {where && <p className="muted small">{where}</p>}
      {log.terpenes.length > 0 && (
        <div className="tags">
          {log.terpenes.map((t) => (
            <span key={t} className={`tag small ${matching.includes(t) ? "glow" : ""}`} title={matching.includes(t) ? "In your Terpene Profile" : undefined}>
              {t}
            </span>
          ))}
        </div>
      )}
      {log.effects.length > 0 && <p className="small">Felt <strong>{log.effects.join(", ")}</strong></p>}
      {log.activities.length > 0 && <p className="small">While <strong>{log.activities.map(activityLabel).join(", ")}</strong></p>}
      {log.smells.length > 0 && <p className="small">Smelled <strong>{log.smells.join(", ")}</strong></p>}
      {log.notes && <p className="notes">“{log.notes}”</p>}
      <div className="card-foot">
        <JointPointButton logId={log.log_id} count={log.joint_points} given={log.given_by_me} own={log.user_id === myId} />
      </div>
    </article>
  );
}
