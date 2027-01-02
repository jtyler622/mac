import Link from "next/link";
import { lookFor } from "@/lib/consumption";
import { createClient } from "@/lib/supabase/server";
import PickedRow, { type Pick } from "./PickedRow";
import "./picked-for-you.css";

/**
 * "Picked for you" on the Strain Journal (JT, 2026-12-29): strains they haven't tried that fit their
 * terpenes, feelings, ratings and how they consume. The matching rules are picked_for_you() in
 * supabase/migrations/20261230000160_picked_for_you.sql; no AI is involved.
 */
export default async function PickedForYou({ userId, goals, quiet = false }: { userId: string; goals: string[]; /** Show nothing when there are no picks. */ quiet?: boolean }) {
  const supabase = await createClient();
  const [{ data, error }, { data: prefs }] = await Promise.all([
    supabase.rpc("picked_for_you", { goals }),
    supabase.from("user_preferences").select("consumption_methods").eq("user_id", userId).maybeSingle(),
  ]);
  // Needs supabase-m22-picked-for-you.sql; without it, the row stays away.
  if (error) return null;
  const picks = (data ?? []) as Pick[];
  if (quiet && picks.length === 0) return null;
  const forms = lookFor((prefs?.consumption_methods ?? []) as string[]);

  return (
    <section className="picked-for-you" aria-labelledby="picked-title">
      <h2 id="picked-title">Picked for you</h2>
      {picks.length === 0 ? (
        <p className="muted small">Pick your feelings above or <Link href="/journal/new">log a strain</Link>, and strains that fit you will show up here.</p>
      ) : (
        <>
          <p className="muted small">Strains you haven&apos;t tried that fit you.{forms && ` Look for them as ${forms}.`}</p>
          <PickedRow key={goals.join()} picks={picks} />
          <details className="picked-why">
            <summary>Why these?</summary>
            <p>
              We match each strain&apos;s usual terpenes with your Terpene Profile, the feelings you&apos;re after and the strains you&apos;ve
              rated. What members say about a strain counts too, and so does how you like to consume. The more you log and rate, the better it gets.
            </p>
            <p>Terpenes vary by brand and batch, and everyone&apos;s body is different. This isn&apos;t medical advice.</p>
          </details>
        </>
      )}
    </section>
  );
}
