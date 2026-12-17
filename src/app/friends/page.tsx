import type { Metadata } from "next";
import { Suspense } from "react";
import Link from "next/link";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import Hearts from "@/components/Hearts";
import { activityLabel } from "@/lib/activities";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Friends | Let's Sesh" };

type CircleLog = {
  log_id: number;
  username: string;
  display_name: string;
  avatar_path: string | null;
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
  matching_terpenes: string[];
  effects: string[];
  activities: string[];
};

const TYPE_LABELS: Record<string, string> = { indica: "Indica", sativa: "Sativa", hybrid: "Hybrid" };

function formatDate(iso: string) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

function Face({ path, name, size }: { path: string | null; name: string; size: number }) {
  return path ? (
    // eslint-disable-next-line @next/next/no-img-element -- small local SVGs
    <img className="circle-avatar" src={path} alt="" width={size} height={size} />
  ) : (
    <span className="circle-avatar letter" style={{ width: size, height: size }} aria-hidden="true">{name.slice(0, 1).toUpperCase()}</span>
  );
}

export default function FriendsPage() {
  return (
    <>
      <SiteHeader />
      <main className="page friends-page">
        <Suspense fallback={<p className="muted">Loading your circle…</p>}>
          <Friends />
        </Suspense>
      </main>
    </>
  );
}

async function Friends() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/friends");

  const { data: circleData } = await supabase.rpc("my_circle");
  const circle = (circleData ?? []) as CircleLog[];

  return (
    <>
      <section>
        <h1>My Circle</h1>
        <p className="muted">What your friends logged in the last 2 weeks. Closest to your Terpene Profile first.</p>
        {circle.length === 0 ? (
          <p className="muted card empty-circle">
            Nothing from friends in the last 2 weeks yet. Tap the cloud button in the corner to add friends or see Suggested Friends.
          </p>
        ) : (
          <div className="circle-feed">
            {circle.map((l) => {
              const where = [l.dispensary_name, [l.dispensary_city, l.dispensary_state].filter(Boolean).join(", ")].filter(Boolean).join(" · ");
              return (
                <article key={l.log_id} className="card circle-log">
                  <Link href={`/u/${l.username}`} className="circle-who">
                    <Face path={l.avatar_path} name={l.display_name} size={56} />
                    <span>
                      <strong>{l.display_name}</strong>
                      <span className="muted small">@{l.username} · {formatDate(l.logged_on)}</span>
                    </span>
                  </Link>
                  <header>
                    <h3>{l.strain_name}</h3>
                    {l.type && <span className={`type type-${l.type}`}>{TYPE_LABELS[l.type] ?? l.type}</span>}
                  </header>
                  <Hearts value={l.hearts} />
                  {l.brand && <p className="small">Brand: <strong>{l.brand}</strong></p>}
                  {where && <p className="muted small">{where}</p>}
                  {l.terpenes.length > 0 && (
                    <div className="tags">
                      {l.terpenes.map((t) => (
                        <span key={t} className={`tag small ${l.matching_terpenes.includes(t) ? "glow" : ""}`} title={l.matching_terpenes.includes(t) ? "In your Terpene Profile" : undefined}>
                          {t}
                        </span>
                      ))}
                    </div>
                  )}
                  {l.effects.length > 0 && <p className="small">Felt <strong>{l.effects.join(", ")}</strong></p>}
                  {l.activities.length > 0 && <p className="small">While <strong>{l.activities.map(activityLabel).join(", ")}</strong></p>}
                  {l.smells.length > 0 && <p className="small">Smelled <strong>{l.smells.join(", ")}</strong></p>}
                  {l.notes && <p className="notes">“{l.notes}”</p>}
                </article>
              );
            })}
          </div>
        )}
      </section>

    </>
  );
}
