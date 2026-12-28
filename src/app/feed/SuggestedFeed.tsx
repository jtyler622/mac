"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { strainLooks } from "@/lib/cloud-look";
import LogCard, { type LogCardData } from "@/components/LogCard";

type Row = { card: LogCardData; matching_terpenes: string[] };
const PAGE = 20;

/** Suggested: other people's recent logs, closest to your terpenes first, loading more as you scroll. */
export default function SuggestedFeed({ initial, myId, favorites }: { initial: Row[]; myId: string | null; favorites: number[] }) {
  const [rows, setRows] = useState(initial);
  const [done, setDone] = useState(initial.length < PAGE);
  const [loading, setLoading] = useState(false);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (done || !sentinel.current) return;
    const el = sentinel.current;
    const observer = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting || loading) return;
      setLoading(true);
      const { data } = await createClient().rpc("feed_suggested", { page_offset: rows.length, page_size: PAGE });
      const more = (data ?? []) as Row[];
      setRows((r) => {
        const seen = new Set(r.map((x) => x.card.log_id));
        return [...r, ...more.filter((x) => !seen.has(x.card.log_id))];
      });
      if (more.length < PAGE) setDone(true);
      setLoading(false);
    }, { rootMargin: "400px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [done, loading, rows.length]);

  if (rows.length === 0) return <p className="muted card empty-circle">No suggested logs from the last 2 weeks yet.</p>;
  const looks = strainLooks(rows.map((r) => r.card));
  return (
    <div className="circle-feed cloud-grid size-m">
      {rows.map((r, i) => (
        <LogCard key={r.card.log_id} log={r.card} matching={r.matching_terpenes} myId={myId} favorites={favorites} showHigh look={looks[i]} />
      ))}
      {!done && <div ref={sentinel} className="muted small feed-more">{loading ? "Loading more…" : ""}</div>}
      {done && rows.length > 3 && <p className="muted small feed-more">You&apos;re all caught up.</p>}
    </div>
  );
}
