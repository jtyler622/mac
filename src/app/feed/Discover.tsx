"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import FluffyCloud from "@/components/FluffyCloud";
import CloudGrid from "@/components/CloudGrid";
import { useAreaSize } from "@/components/CloudSizeArea";
import LogCard, { type LogCardData } from "@/components/LogCard";
import StrainCloud from "@/components/StrainCloud";
import ToTryButton from "@/components/ToTryButton";
import { strainLooks } from "@/lib/cloud-look";
import { cloudsPerRow } from "@/lib/cloud-size";

export type DiscoverStrain = {
  strain_id: number;
  name: string;
  users: number;
  logs: number;
  terpenes: string[];
  tried: boolean;
  favorite: boolean;
  on_list: boolean;
  /** The newest post behind this cloud; missing until the discover-posters SQL has run. */
  latest?: LogCardData | null;
};
export type DiscoverStat = { label: string; value: string | null; detail: string | null };

/**
 * Discover (JT's sketch): a section at the bottom of the Feed, past friends' posts, with lists
 * of strain clouds, each with its own search. A cloud shows who posted that strain last, and opens
 * to their whole post (JT, 2026-12-28). They're the Strain Journal's clouds at the page's size
 * (JT, 2026-12-30): two rows at first, then "Show more".
 */
export default function Discover({
  popular,
  circle,
  feelings,
  firstFeeling,
  byFeeling,
  stats,
  myId,
  favorites,
}: {
  popular: DiscoverStrain[];
  circle: DiscoverStrain[] | null;
  feelings: string[];
  firstFeeling: string | null;
  byFeeling: DiscoverStrain[];
  stats: DiscoverStat[];
  myId: string | null;
  /** Strain ids the viewer starred. */
  favorites: number[];
}) {
  const viewer = { myId, favorites };
  const [feeling, setFeeling] = useState(firstFeeling);
  return (
    <section className="discover" aria-labelledby="discover-title">
      <div className="discover-break">
        <h2 id="discover-title">Discover</h2>
      </div>

      <StrainRow title="Popular Strains" kind="popular" initial={popular} {...viewer} empty="Nothing logged this month yet." describe={(s) => `${s.users} ${s.users === 1 ? "person" : "people"} logged it this month`} verb="logged" />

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
            {...viewer}
            empty={`No strains felt ${feeling} this month.`}
            describe={(s) => `${s.users} ${s.users === 1 ? "person" : "people"} felt ${feeling}`}
            verb="felt it"
            nested
          />
        ) : null}
      </div>

      {circle ? (
        <StrainRow title="My Circle" kind="circle" initial={circle} {...viewer} empty="Your friends haven't logged anything this month." describe={(s) => `${s.users} ${s.users === 1 ? "friend" : "friends"} logged this`} verb="logged" />
      ) : null}

      <div className="discover-row">
        <h3>Popular Stats</h3>
        <p className="muted small">This week on Let&apos;s Sesh.</p>
        <ul className="discover-list" tabIndex={0} aria-label="Popular Stats">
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
  myId,
  favorites,
  empty,
  describe,
  verb,
  nested = false,
}: {
  title: string;
  kind: "popular" | "feeling" | "circle";
  feeling?: string;
  initial: DiscoverStrain[] | null;
  myId: string | null;
  favorites: number[];
  empty: string;
  describe: (s: DiscoverStrain) => string;
  /** For the smallest clouds: "9 logged". */
  verb: string;
  nested?: boolean;
}) {
  const [items, setItems] = useState<DiscoverStrain[] | null>(initial);
  const [search, setSearch] = useState("");
  const [failed, setFailed] = useState(false);
  const [all, setAll] = useState(false);
  const size = useAreaSize();
  const perRow = cloudsPerRow(size);
  const listed = (items ?? []).slice(0, all ? undefined : Math.max(3, perRow * 2));
  const looks = strainLooks(listed.map((s) => s.latest ?? bare(s)), perRow);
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
        <>
          <CloudGrid size={size} label={title}>
            {listed.map((s, i) => {
              const note = { full: describe(s) + (s.tried ? " · ✓ You've tried it" : ""), short: <>{s.users} {verb}{s.tried ? <span className="sc-note-extra"> · ✓ tried</span> : null}</> };
              const toTry = <ToTryButton strainId={s.strain_id} strainName={s.name} onList={s.on_list} signedIn={myId !== null} />;
              return (
                <li key={s.strain_id}>
                  {s.latest ? (
                    <LogCard log={s.latest} myId={myId} favorites={favorites} showHigh size={size} look={looks[i]} note={note} button={toTry} />
                  ) : (
                    <StrainCloud
                      size={size}
                      look={looks[i]}
                      seed={s.strain_id}
                      data={bare(s)}
                      favorite={{ strainId: s.strain_id, on: favorites.includes(s.strain_id), signedIn: myId !== null }}
                      note={note}
                      footer={toTry}
                    />
                  )}
                </li>
              );
            })}
          </CloudGrid>
          {items.length > listed.length ? (
            <button type="button" className="button-ghost clouds-more" onClick={() => setAll(true)}>
              Show {items.length - listed.length} more<span className="sr-only"> in {title}</span>
            </button>
          ) : null}
        </>
      )}
    </div>
  );
}

/** A strain with no post to show: just its name and usual terpenes. */
function bare(s: DiscoverStrain) {
  return {
    strainName: s.name, brand: null, dispensaryName: null, city: null, state: null, loggedOn: "", loggedWhen: "This month", type: null, hearts: null, notes: null,
    terpenes: s.terpenes.map((name) => ({ name, color: null, percent: null })), effects: [], smells: [], activities: [],
  };
}
