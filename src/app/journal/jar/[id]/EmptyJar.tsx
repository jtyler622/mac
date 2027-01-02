"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import HeartPicker from "@/components/HeartPicker";
import MasonJar from "@/components/MasonJar";
import { postError } from "@/lib/posts";
import { createClient } from "@/lib/supabase/client";

const ANSWERS = [["yes", "Yes"], ["maybe", "Maybe"], ["no", "No"]] as const;
type Answer = (typeof ANSWERS)[number][0];

export default function EmptyJar({ id, logId, strain, recap, clouds, hearts: saved, again: answered }: { id: number; logId: number | null; strain: string; recap: string; clouds: string[]; hearts: number | null; again: Answer | null }) {
  const router = useRouter();
  const [hearts, setHearts] = useState(saved);
  const [again, setAgain] = useState(answered);
  const [error, setError] = useState<string | null>(null);
  const [busy, start] = useTransition();

  /** Shows the new answer right away, and takes it back if it didn't save. */
  function save(work: () => PromiseLike<{ error: { message: string } | null }>, undo: () => void, then?: () => void) {
    setError(null);
    start(async () => {
      const { error: e } = await work();
      if (!e) return then?.();
      undo();
      setError(postError(e.message, "That didn't save. Please try again."));
    });
  }

  return (
    <div>
      <MasonJar clouds={clouds}>
        <p className="jar-kicker">That&apos;s the jar!</p>
        <h1>{strain}</h1>
        {logId !== null && (
          <HeartPicker hearts={hearts} onPick={(n) => {
            const before = hearts;
            setHearts(n);
            save(() => createClient().from("strain_logs").update({ hearts: n, hearts_auto: false }).eq("id", logId), () => setHearts(before));
          }} />
        )}
        <p>{recap}</p>
        <h3 id="again">Would you get it again?</h3>
        <div className="chips tight jar-chips" role="group" aria-labelledby="again">
          {ANSWERS.map(([key, label]) => (
            <button key={key} type="button" className={`chip${again === key ? " selected" : ""}`} aria-pressed={again === key} onClick={() => {
              const before = again;
              setAgain(key);
              save(() => createClient().rpc("rate_jar", { jar: id, answer: key }), () => setAgain(before));
            }}>{label}</button>
          ))}
        </div>
      </MasonJar>
      {error && <p className="form-error center" role="alert">{error}</p>}
      <p className="jar-links">
        <button type="button" className="link-button" disabled={busy} onClick={() => save(() => createClient().rpc("close_jar", { jar: id, empty: false }), () => {}, () => router.push("/journal"))}>Not empty yet</button>
        <Link href="/journal">Back to my journal</Link>
      </p>
    </div>
  );
}
