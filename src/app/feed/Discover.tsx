"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import FluffyCloud from "@/components/FluffyCloud";
import TriedHeart from "@/components/TriedHeart";
import ToTryButton from "@/components/ToTryButton";

export type DiscoverStrain = {
  strain_id: number;
  name: string;
  users: number;
  logs: number;
  terpenes: string[];
  tried: boolean;
  favorite: boolean;
  on_list: boolean;
};
export type DiscoverStat = { label: string; value: string | null; detail: string | null };

/**
 * Discover (JT's sketch): a section at the bottom of the Feed, past friends' posts, with rows
 * of strain clouds. Each strain row has its own search.
 */
export default function Discover({
  popular,
  circle,
  feelings,
  firstFeeling,
  byFeeling,
  stats,
  signedIn,
}: {
  popular: DiscoverStrain[];
  circle: DiscoverStrain[] | null;
  feelings: string[];
  firstFeeling: string | null;
  byFeeling: DiscoverStrain[];
  stats: DiscoverStat[];
  signedIn: boolean;
}) {
  const [feeling, setFeeling] = useState(firstFeeling);
  return (
    <section className="discover" aria-labelledby="discover-title">
      <div className="discover-break">
        <h2 id="discover-title">Discover</h2>
      </div>

      <StrainRow title="Popular Strains" kind="popular" initial={popular} signedIn={signedIn} empty="Nothing logged this month yet." describe={(s) => `${s.users} ${s.users === 1 ? "person" : "people"} logged it this month`} />

      <div className="discover-row">
        <h3 id="discover-feelings">Effects</h3>
        {feelings.length === 0 ? (
          <p className="muted small">No feelings picked this month yet.</p>
        ) : (
          <div className="discover-feelings" role="group" aria-labelledby="discover-feelings">
            {feelings.map((f) => (
              <button key={f} type="button" className={`tag discover-feeling${f === feeling ? " on" : ""}`} aria-pressed={f === feeling} onClick={() => setFeeling(f)}>
                {f}
              </button>
            ))}
          </div>
        )}
        {feeling ? (
          <StrainRow
            key={feeling}
            title={`Strains that felt ${feeling}`}
            kind="feeling"
            feeling={feeling}
            initial={feeling === firstFeeling ? byFeeling : null}
            signedIn={signedIn}
            empty={`No strains felt ${feeling} this month.`}
            describe={(s) => `${s.users} ${s.users === 1 ? "person" : "people"} felt ${feeling}`}
            nested
          />
        ) : null}
      </div>

      {circle ? (
        <StrainRow title="My Circle" kind="circle" initial={circle} signedIn={signedIn} empty="Your friends haven't logged anything this month." describe={(s) => `${s.users} ${s.users === 1 ? "friend" : "friends"} logged this`} />
      ) : null}

      <div className="discover-row">
        <h3>Popular Stats</h3>
        <p className="muted small">This week on Let&apos;s Sesh.</p>
        <ul className="discover-list">
          {stats.filter((s) => s.value).map((s) => (
            <li key={s.label} className="discover-cloud stat">
              <FluffyCloud width={200} height={150} />
              <div className="discover-cloud-body">
                <p className="discover-stat-label">{s.label}</p>
                <p className="discover-stat-value">{s.value}</p>
                {s.detail ? <p className="muted small">{s.detail}</p> : null}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function StrainRow({
  title,
  kind,
  feeling,
  initial,
  signedIn,
  empty,
  describe,
  nested = false,
}: {
  title: string;
  kind: "popular" | "feeling" | "circle";
  feeling?: string;
  initial: DiscoverStrain[] | null;
  signedIn: boolean;
  empty: string;
  describe: (s: DiscoverStrain) => string;
  nested?: boolean;
}) {
  const [items, setItems] = useState<DiscoverStrain[] | null>(initial);
  const [search, setSearch] = useState("");
  const [failed, setFailed] = useState(false);
  // The search the shown list matches ("" = the first list from the server).
  const shown = useRef<string | null>(initial !== null ? "" : null);
  const searchId = `discover-search-${kind}`;

  useEffect(() => {
    const q = search.trim();
    if (shown.current === q) return;
    let live = true;
    const t = setTimeout(async () => {
      const { data, error } = await createClient().rpc("discover_strains", { row_kind: kind, search: q || null, feeling: feeling ?? null, max_results: 12 });
      if (!live) return;
      shown.current = q;
      setFailed(!!error);
      setItems((data ?? []) as DiscoverStrain[]);
    }, search ? 300 : 0);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [search, kind, feeling]);

  const Heading = nested ? "h4" : "h3";
  return (
    <div className={nested ? "discover-subrow" : "discover-row"}>
      <div className="discover-row-head">
        <Heading>{title}</Heading>
        <label className="discover-search" htmlFor={searchId}>
          <span className="sr-only">Search {title}</span>
          <input id={searchId} type="search" placeholder="Search strains" value={search} onChange={(e) => setSearch(e.target.value)} maxLength={60} />
        </label>
      </div>
      {items === null ? (
        <p className="muted small">Loading…</p>
      ) : failed ? (
        <p className="muted small">Discover couldn&apos;t load. Try again in a bit.</p>
      ) : items.length === 0 ? (
        <p className="muted small">{search ? `No strains match "${search}".` : empty}</p>
      ) : (
        <ul className="discover-list" aria-label={title}>
          {items.map((s) => (
            <li key={s.strain_id} className="discover-cloud">
              <FluffyCloud width={200} height={170} />
              <div className="discover-cloud-body">
                <div className="discover-cloud-top">
                  <TriedHeart tried={s.tried} favorite={s.favorite} />
                  <ToTryButton strainId={s.strain_id} strainName={s.name} onList={s.on_list} signedIn={signedIn} />
                </div>
                <p className="discover-name">{s.name}</p>
                <p className="muted small">{describe(s)}</p>
                {s.terpenes.length > 0 ? (
                  <p className="discover-terps">
                    {s.terpenes.map((t) => <Link key={t} href={`/terpenes/${encodeURIComponent(t)}`} className="tag small">{t}</Link>)}
                  </p>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
