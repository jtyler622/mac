"use client";

import { useEffect, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { postError, REPORT_REASONS } from "@/lib/posts";

/** Report a post or one comment to the moderators. */
export default function ReportDialog({ postId, commentId, username, onClose }: { postId: number; commentId?: number; username: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [why, setWhy] = useState("");
  const [other, setOther] = useState("");
  const [state, setState] = useState<"pick" | "sending" | "sent">("pick");
  const [error, setError] = useState("");

  useEffect(() => { ref.current?.showModal(); }, []);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!why) return setError("Pick a reason first.");
    setState("sending");
    const { error: e2 } = await createClient().rpc("report_post", { post: postId, why, on_comment: commentId ?? null, other: other || null });
    setError(e2 ? postError(e2.message, "That didn't send. Try again.") : "");
    setState(e2 ? "pick" : "sent");
  }

  return (
    <dialog ref={ref} className="notice-dialog" aria-labelledby="report-title" onClose={onClose}>
      <h2 id="report-title">{state === "sent" ? "Thanks for your report" : `Quickly tell us why you reported ${username}'s ${commentId ? "comment" : "post"}`}</h2>
      {state === "sent" ? (
        <>
          <p role="status">A moderator will take a look.</p>
          <button type="button" className="button-primary" onClick={() => ref.current?.close()}>Peace</button>
        </>
      ) : (
        <form onSubmit={send} className="report-form">
          <fieldset>
            <legend className="sr-only">Reason</legend>
            {REPORT_REASONS.map((r) => (
              <label key={r.value}><input type="radio" name="why" value={r.value} checked={why === r.value} onChange={() => setWhy(r.value)} /> {r.label}</label>
            ))}
          </fieldset>
          {why === "other" ? <input value={other} maxLength={300} onChange={(e) => setOther(e.target.value)} aria-label="What happened?" placeholder="What happened?" /> : null}
          {error ? <p className="form-error" role="alert">{error}</p> : null}
          <div className="form-actions">
            <button type="button" className="button-ghost" onClick={() => ref.current?.close()}>Cancel</button>
            <button type="submit" className="button-primary" disabled={state === "sending"}>{state === "sending" ? "Sending…" : "Send report"}</button>
          </div>
        </form>
      )}
    </dialog>
  );
}
