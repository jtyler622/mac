"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import StrainCloud, { type StrainCloudData } from "@/components/StrainCloud";
import JointPointButton from "@/components/JointPointButton";
import CloudButton from "@/components/CloudButton";
import CloudGrid from "@/components/CloudGrid";
import CloudSizePicker, { useCloudSize } from "@/components/CloudSizePicker";
import FilterIcon from "@/components/icons/FilterIcon";
import ToTryIcon from "@/components/icons/ToTryIcon";
import { CLOUD_SIZES, type CloudSizeChoice } from "@/lib/cloud-size";
import { createClient } from "@/lib/supabase/client";
import { strainLooks } from "@/lib/cloud-look";

export type JournalEntry = {
  id: number;
  strainId: number | null;
  starred: boolean;
  coaUrl: string | null;
  jointPoints: number;
  /** Their own buddy liked it (counted in jointPoints). */
  dougy: boolean;
  cloud: StrainCloudData;
};

/** Clouds drawn at a time; a long journal shows the rest with "Show more". */
const PAGE = 48;
const NO_FILTER = { name: "", hearts: "", type: "", terpene: "", feeling: "" };
type Filter = typeof NO_FILTER;

function matches({ cloud }: JournalEntry, f: Filter) {
  const name = f.name.trim().toLowerCase();
  return (
    (!name || cloud.strainName.toLowerCase().includes(name)) &&
    (!f.hearts || (f.hearts === "none" ? !cloud.hearts : (cloud.hearts ?? 0) >= Number(f.hearts))) &&
    (!f.type || cloud.type === f.type) &&
    (!f.terpene || cloud.terpenes.some((t) => t.name === f.terpene)) &&
    (!f.feeling || cloud.effects.includes(f.feeling))
  );
}

const unique = (names: string[]) => [...new Set(names)].sort((a, b) => a.localeCompare(b));

/**
 * The Strain Journal (JT's sketch, 2026-12-18): "+≡ Want to try" and "+ New" clouds at the
 * top right with a small filter icon to their left (JT, 2026-12-26), then the entries, which
 * shrink from one to four per row as the journal grows. Everything in between (Terpene
 * Profile, favorites, recent strains) steps aside while a filter is on.
 */
export default function JournalView({ entries, sort, sizeChoice, inJars = null, children }: { entries: JournalEntry[]; sort: "new" | "top"; sizeChoice: CloudSizeChoice; /** Strains that are in a jar; null when jars can't be used yet. */ inJars?: number[] | null; children: ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const [limit, setLimit] = useState(PAGE);

  const shown = useMemo(() => entries.filter((e) => matches(e, filter)), [entries, filter]);
  const terpenes = useMemo(() => unique(entries.flatMap((e) => e.cloud.terpenes.map((t) => t.name))), [entries]);
  const feelings = useMemo(() => unique(entries.flatMap((e) => e.cloud.effects)), [entries]);
  const { size, choice, choose } = useCloudSize("journal", sizeChoice, shown.length);
  const active = Object.values(filter).filter((v) => v.trim()).length;

  // Something else to compare it with.
  const comparable = (e: JournalEntry) => entries.some((o) => o.strainId !== e.strainId);
  const looks = strainLooks(shown.slice(0, limit).map((e) => e.cloud), CLOUD_SIZES.find((s) => s.size === size)?.perRow);

  async function putInJar(id: number) {
    const { error } = await createClient().rpc("open_jar", { log: id });
    if (error) return;
    router.refresh();
    window.scrollTo({ top: 0 });
  }

  function set(change: Partial<Filter>) {
    setFilter((f) => ({ ...f, ...change }));
    setLimit(PAGE);
  }

  return (
    <>
      <div className="journal-head">
        <h1>My Strain Journal</h1>
        <div className="cloud-tools">
          {entries.length > 0 && (
            <CloudButton
              className="icon"
              label={active > 0 ? `Filter and sort, ${active} on` : "Filter and sort"}
              onClick={() => setOpen(!open)}
              expanded={open}
              controls="journal-filter"
            >
              <FilterIcon />
              {active > 0 && <span className="cloud-button-count">{active}</span>}
            </CloudButton>
          )}
          <CloudButton href="/try"><ToTryIcon /> Want to try</CloudButton>
          <CloudButton href="/journal/new"><span aria-hidden="true">⊕</span> New</CloudButton>
        </div>
      </div>

      {open && (
        <div id="journal-filter" className="cloud-filter" role="group" aria-label="Filter your journal">
          <label>
            Sort by
            <select value={sort} onChange={(e) => router.push(e.target.value === "top" ? "/journal?sort=top" : "/journal", { scroll: false })}>
              <option value="new">Newest</option>
              <option value="top">Top rated</option>
            </select>
          </label>
          <label>
            Strain name
            <input type="search" value={filter.name} onChange={(e) => set({ name: e.target.value })} placeholder="Any strain" />
          </label>
          <label>
            Hearts
            <select value={filter.hearts} onChange={(e) => set({ hearts: e.target.value })}>
              <option value="">Any</option>
              <option value="5">5 hearts</option>
              <option value="4">4 or more</option>
              <option value="3">3 or more</option>
              <option value="none">Not rated yet</option>
            </select>
          </label>
          <label>
            Type
            <select value={filter.type} onChange={(e) => set({ type: e.target.value })}>
              <option value="">Any</option>
              <option value="indica">Indica</option>
              <option value="sativa">Sativa</option>
              <option value="hybrid">Hybrid</option>
            </select>
          </label>
          <label>
            Terpene
            <select value={filter.terpene} onChange={(e) => set({ terpene: e.target.value })}>
              <option value="">Any</option>
              {terpenes.map((t) => <option key={t}>{t}</option>)}
            </select>
          </label>
          <label>
            Feeling
            <select value={filter.feeling} onChange={(e) => set({ feeling: e.target.value })}>
              <option value="">Any</option>
              {feelings.map((f) => <option key={f}>{f}</option>)}
            </select>
          </label>
          <div className="cloud-filter-foot">
            {active > 0 && <button type="button" className="link-button" onClick={() => set(NO_FILTER)}>Clear filters</button>}
            <button type="button" className="link-button" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}

      {active === 0 && children}

      {entries.length > 0 && (
        <>
          <CloudSizePicker choice={choice} onChoose={choose} />
          <p className={active > 0 ? "cloud-count" : "sr-only"} role="status">
            {active > 0 ? `Showing ${shown.length} of ${entries.length}` : ""}
          </p>
          {shown.length === 0 && (
            <div className="top-empty">
              <strong>No strains match that filter.</strong>
              <p><button type="button" className="link-button" onClick={() => set(NO_FILTER)}>Clear filters</button></p>
            </div>
          )}
          <CloudGrid size={size} label="Journal entries">
            {shown.slice(0, limit).map((e, i) => (
              <li key={e.id}>
                <StrainCloud
                  size={size}
                  look={looks[i]}
                  seed={e.id}
                  data={e.cloud}
                  favorite={e.strainId !== null ? { strainId: e.strainId, on: e.starred } : undefined}
                  footer={<JointPointButton logId={e.id} count={e.jointPoints} given={false} own dougy={e.dougy} />}
                  actions={
                    <>
                      {e.coaUrl && (
                        <a href={e.coaUrl} target="_blank" rel="noopener noreferrer nofollow" className="link-button" title="Lab report from the package">
                          🔬 Lab report
                        </a>
                      )}
                      {!e.cloud.hearts && comparable(e) && (
                        // Closes this cloud, so the pop-up isn't hidden behind it.
                        <Link href={`/journal?rank=${e.id}`} scroll={false} className="link-button" onClick={(ev) => ev.currentTarget.closest("dialog")?.close()}>
                          Compare to rate
                        </Link>
                      )}
                      {inJars && e.strainId !== null && !inJars.includes(e.strainId) && (
                        <button type="button" className="link-button" onClick={(ev) => { ev.currentTarget.closest("dialog")?.close(); void putInJar(e.id); }}>Put in my jar</button>
                      )}
                      {e.cloud.effects.length === 0 && <Link href={`/journal/${e.id}/feel`} className="link-button">Add feelings</Link>}
                      <Link href={`/journal/${e.id}/edit`} className="link-button">Edit</Link>
                    </>
                  }
                />
              </li>
            ))}
          </CloudGrid>
          {shown.length > limit && (
            <button type="button" className="button-ghost clouds-more" onClick={() => setLimit(limit + PAGE)}>
              Show more ({shown.length - limit} left)
            </button>
          )}
        </>
      )}
    </>
  );
}
