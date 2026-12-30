"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import "./check-in.css";

type Row = { log_id: number; method: string; ask_at: string; strain_logs: { strains: { name: string } | null } | null };
const DAY = 86400000;

/**
 * "How do you feel?" on the site itself, for people without notifications (or who missed theirs).
 * A small card at the bottom of any page once a quick log's time is up; it never covers the whole page.
 */
export default function CheckInPrompt() {
  const pathname = usePathname();
  const [due, setDue] = useState<Row | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [checks, setChecks] = useState(0);
  const again = useCallback(() => setChecks((n) => n + 1), []);

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const supabase = createClient();
    (async () => {
      const { data: auth } = await supabase.auth.getSession();
      if (!auth.session || stopped) return;
      const { data } = await supabase
        .from("check_ins")
        .select("log_id, method, ask_at, strain_logs (strains (name))")
        .is("done_at", null)
        .gt("ask_at", new Date(Date.now() - DAY).toISOString())
        .order("ask_at")
        .limit(1);
      const next = (data as unknown as Row[] | null)?.[0];
      if (!next || stopped) return;
      const wait = new Date(next.ask_at).getTime() - Date.now();
      if (wait <= 0) setDue(next);
      // Still on this page when the time comes: ask then.
      else timer = setTimeout(() => !stopped && setDue(next), wait);
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [checks]);

  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), 5000);
    return () => clearTimeout(timer);
  }, [note]);

  // Already answering, or filling in an entry.
  if (/^\/journal\/(new|\d+)/.test(pathname)) return null;
  if (note) return <div className="check-in" role="status"><p>{note}</p></div>;
  if (!due) return null;

  const edible = due.method === "edible";
  const name = due.strain_logs?.strains?.name;
  const feel = `/journal/${due.log_id}/feel`;

  async function answer(rpc: "snooze_check_in" | "finish_check_in") {
    const id = due!.log_id;
    setDue(null);
    const { data } = await createClient().rpc(rpc, { log: id });
    if (rpc === "snooze_check_in") setNote(data ? "No rush. We'll ask again in 30 minutes." : "OK, we'll stop asking. You can add your feelings from your journal any time.");
    again();
  }

  return (
    <section className="check-in" aria-labelledby="check-in-title">
      <button type="button" className="check-in-close" aria-label="Skip this check-in" onClick={() => answer("finish_check_in")}>✕</button>
      <h2 id="check-in-title">{edible ? "Hit, or not yet?" : "How do you feel?"}</h2>
      {name && <p className="muted small">{name}</p>}
      <div className="check-in-buttons">
        {edible ? (
          <>
            <Link href={`${feel}?hit=1`} className="button-primary small-button">Hit</Link>
            <button type="button" className="button-ghost small-button" onClick={() => answer("snooze_check_in")}>Not yet</button>
          </>
        ) : (
          <Link href={feel} className="button-primary small-button">Add my feelings</Link>
        )}
      </div>
    </section>
  );
}
