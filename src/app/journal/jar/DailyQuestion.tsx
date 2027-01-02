"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { postError } from "@/lib/posts";
import { createClient } from "@/lib/supabase/client";

type Question = {
  post_id: number; question: string; answers: number; answered: boolean;
  latest: { id: number; body: string; username: string; avatar_path: string | null }[];
};
const load = async () => ((await createClient().rpc("today_question")).data as Question[] | null)?.[0] ?? null;

/** The question of the day. It's a post on Posts, so an answer is a comment there and can be reported like any other. */
export default function DailyQuestion() {
  const [q, setQ] = useState<Question | null>(null);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    void load().then((next) => live && setQ(next), () => {});
    return () => {
      live = false;
    };
  }, []);

  if (!q) return null;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    const { error: e2 } = await createClient().rpc("add_post_comment", { post: q!.post_id, comment: text });
    if (e2) setError(postError(e2.message, "Your answer didn't post. Try again."));
    else {
      setText("");
      const mine = { ...q!, answered: true, answers: q!.answers + 1 };
      setQ((await load().catch(() => null)) ?? mine);
    }
    setBusy(false);
  }

  return (
    <section className="jar-card" aria-labelledby="daily-question">
      <p className="jar-kicker">Today&apos;s question</p>
      <h3 id="daily-question">{q.question}</h3>
      {q.answered ? <p className="small" role="status">You answered! New question tomorrow.</p> : (
        <form onSubmit={send} className="daily-form">
          <label htmlFor="daily-answer" className="sr-only">Your answer. Everyone can see it.</label>
          <input id="daily-answer" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Your answer…" autoComplete="off" />
          <button type="submit" className="button-primary small-button" disabled={busy || !text.trim()}>{busy ? "Posting…" : "Post"}</button>
        </form>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {q.latest.length > 0 && (
        <ul className="daily-answers">
          {q.latest.map((a) => (
            <li key={a.id}>
              {a.avatar_path && <img src={a.avatar_path} alt="" width={34} height={34} />}
              <div><Link href={`/u/${a.username}`}>@{a.username}</Link><p>{a.body}</p></div>
            </li>
          ))}
        </ul>
      )}
      <p className="small"><Link href={`/posts/${q.post_id}`}>{q.answers > 0 ? `See all the answers (${q.answers})` : "Open it on Posts"}</Link></p>
    </section>
  );
}
