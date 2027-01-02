import { isTeam } from "@/lib/posts";
import type { ReactNode } from "react";
import Link from "next/link";
import Hearts from "@/components/Hearts";
import TerpeneCloud from "@/components/TerpeneCloud";
import JointIcon from "@/components/JointIcon";
import FavoriteStar from "@/components/FavoriteStar";
import { activityLabel } from "@/lib/activities";
import RecentStrains from "@/components/RecentStrains";
import type { RecentStrain } from "@/lib/recent";

export type Terpene = { terpene_id: number; name: string; color: string | null; effects: string[]; five_heart_logs: number; source: string };
export type Favorite = {
  strain_id: number;
  name: string;
  source: string;
  five_heart_logs: number;
  log_id: number | null;
  logged_on: string | null;
  type: string | null;
  brand: string | null;
  notes: string | null;
  hearts: number | null;
  terpenes: string[];
};
export type Avatar = { name: string; image_path: string };

const TYPE_LABELS: Record<string, string> = { indica: "Indica", sativa: "Sativa", hybrid: "Hybrid" };

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

export type ProfileViewProps = {
  displayName: string;
  username: string;
  avatar: Avatar | null;
  feelings: string[];
  activities: string[];
  terpenes: Terpene[];
  favorites: Favorite[];
  /** false when showing someone else's profile. */
  own?: boolean;
  /** Shown in place of "Edit profile" on someone else's profile (e.g. Add friend). */
  action?: ReactNode;
  /** Joint Points given and received. */
  jointPoints?: { sent: number; received: number } | null;
  /** The last few different strains they logged. */
  recent?: RecentStrain[];
  /** The buddy picker, under the Terpene Profile on your own profile. */
  buddies?: ReactNode;
};

/** The profile layout: profile and Terpene Profile (with Buddies under it) side by side, Favorite Strains below. */
export default function ProfileView({ displayName, username, avatar, feelings, activities, terpenes: terps, favorites: favs, own = true, action, jointPoints, recent = [], buddies }: ProfileViewProps) {
  return (
    <div className="profile">
      <section className="profile-top">
        <div className="card profile-card">
          {/* eslint-disable-next-line @next/next/no-img-element -- small local SVGs */}
          {avatar && <img className="profile-avatar" src={avatar.image_path} alt={avatar.name} width={120} height={120} />}
          <h1>{displayName}</h1>
          <p className="handle">@{username} {isTeam(username) ? <span className="team-tag">Let&apos;s Sesh team</span> : null}</p>
          {favs.length > 0 && (
            <ul className="fav-bubbles" aria-label="Favorite strains">
              {favs.slice(0, 3).map((f) => (
                <li key={f.strain_id} className="fav-bubble">{f.name}</li>
              ))}
            </ul>
          )}
          {jointPoints && (
            <div className="jp-box" title="1 Joint Point for every strain logged, plus every one others give your logs, posts and live sesh comments">
              <JointIcon />
              <div>
                <p className="jp-box-count">{jointPoints.received.toLocaleString()}</p>
                <p className="jp-box-label">{jointPoints.received === 1 ? "joint point" : "joint points"} earned</p>
              </div>
            </div>
          )}
          {feelings.length > 0 && (
            <div className="profile-row">
              <span className="label">Likes to feel</span>
              <div className="tags">{feelings.map((f) => <span key={f} className="tag">{f}</span>)}</div>
            </div>
          )}
          {activities.length > 0 && (
            <div className="profile-row">
              <span className="label">Favorite activities</span>
              <div className="tags">{activities.map((a) => <span key={a} className="tag">{activityLabel(a)}</span>)}</div>
            </div>
          )}
          {own ? <Link href="/profile/edit" className="button-ghost">⚙️ Settings</Link> : action}
        </div>

        <div className="profile-side">
          <div className="card terpene-card">
            <h2>Terpene Profile</h2>
            {terps.length === 0 ? (
              <p className="muted">{own ? "Pick your terpenes to build your Terpene Profile." : "No Terpene Profile yet."}</p>
            ) : (
              <ol className="terpene-list">
                {terps.map((t) => (
                  <li key={t.terpene_id}>
                    <p className="terpene-name">
                      <TerpeneCloud name={t.name} color={t.color} />
                      {t.source === "learned" && (
                        <span className="learned" title={`On ${t.five_heart_logs} of your 5-heart logs`}>
                          {own ? "from your 5-heart logs" : "from 5-heart logs"}
                        </span>
                      )}
                    </p>
                    <div className="tags">{t.effects.map((e) => <span key={e} className="tag small">{e}</span>)}</div>
                  </li>
                ))}
              </ol>
            )}
            {own && <p className="muted small">Terpenes on strains you rate 5 hearts more than once move to the top.</p>}
            <Link href="/terpenes" className="button-ghost terp-library-cta">Explore the Terpene Library →</Link>
          </div>
          {buddies}
        </div>
      </section>

      <RecentStrains items={recent} own={own} />

      <section className="favorites">
        <h2>Favorite Strains</h2>
        {own && <p className="small"><Link href="/journal">See your full Strain Journal</Link></p>}
        {favs.length === 0 ? (
          own ? (
            <p className="muted">
              Log strains you love with 5 hearts and they&apos;ll show up here.{" "}
              <Link href="/journal/new">Log a strain</Link>
            </p>
          ) : (
            <p className="muted">No favorite strains yet.</p>
          )
        ) : (
          <div className="favorite-grid">
            {favs.map((f) => (
              <article key={f.strain_id} className="card strain-card">
                <header>
                  <h3>{f.name}</h3>
                  {own && <FavoriteStar strainId={f.strain_id} starred={f.source === "picked"} />}
                  {f.type && <span className={`type type-${f.type}`}>{TYPE_LABELS[f.type] ?? f.type}</span>}
                </header>
                {f.log_id ? (
                  <>
                    <Hearts value={f.hearts} />
                    {f.terpenes.length > 0 && (
                      <div className="tags">{f.terpenes.map((t) => <span key={t} className="tag small">{t}</span>)}</div>
                    )}
                    {f.notes && <p className="notes">“{f.notes}”</p>}
                    <p className="muted small">
                      Last logged {f.logged_on && formatDate(f.logged_on)}
                      {f.brand ? ` · ${f.brand}` : ""}
                      {f.source === "earned" ? ` · ${f.five_heart_logs}× 5 hearts` : ""}
                    </p>
                  </>
                ) : (
                  <p className="muted small">{own ? "Picked at sign-up. Log it to add your notes and rating." : "Picked at sign-up."}</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
