"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { POST_BUCKET, postError, REPORT_REASONS } from "@/lib/posts";

export type Reported = {
  post_id: number; comment_id: number | null; title: string; body: string | null; username: string;
  reasons: string[]; notes: string[]; reports: number; hidden: boolean;
};

const label = (r: string) => REPORT_REASONS.find((x) => x.value === r)?.label ?? r;

/** Moderators keep a reported post (it shows again) or delete it. */
export default function ReportQueue({ initial }: { initial: Reported[] }) {
  const [items, setItems] = useState(initial);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState<Reported | null>(null);

  async function settle(item: Reported, keep: boolean) {
    setBusy(true);
    setError("");
    const supabase = createClient();
    const { data, error: e } = keep
      ? await supabase.rpc("keep_reported", { post: item.post_id, on_comment: item.comment_id })
      : item.comment_id
        ? await supabase.rpc("delete_post_comment", { comment_id: item.comment_id })
        : await supabase.rpc("delete_post", { post: item.post_id });
    if (e) setError(postError(e.message, "That didn't work. Try again."));
    else {
      if (!keep && !item.comment_id && Array.isArray(data) && data.length) {
        await supabase.storage.from(POST_BUCKET).remove(data as string[]).catch(() => null);
      }
      // Deleting a post also clears the reports on its comments.
      setItems((list) => list.filter((x) => x !== item && !(!keep && !item.comment_id && x.post_id === item.post_id)));
      setSure(null);
    }
    setBusy(false);
  }

  if (items.length === 0) return <p>Nothing to look at right now.</p>;
  return (
    <>
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <ul className="report-list">
        {items.map((r) => (
          <li key={`${r.post_id}-${r.comment_id ?? 0}`} className="card">
            <h2><Link href={`/posts/${r.post_id}`}>{r.title}</Link></h2>
            <p className="muted small">
              {r.comment_id ? "Comment" : "Post"} by @{r.username}. {r.reports} {r.reports === 1 ? "report" : "reports"}: {r.reasons.map(label).join(", ")}.{r.hidden ? " Hidden for now." : ""}
            </p>
            {r.notes.map((n, i) => <p key={i} className="small">They said: {n}</p>)}
            {r.body ? <p className="post-words">{r.body}</p> : null}
            <div className="post-actions">
              <button type="button" className="button-ghost small-button" disabled={busy} onClick={() => settle(r, true)}>Keep it</button>
              {sure === r ? (
                <button type="button" className="button-ghost danger small-button" disabled={busy} onClick={() => settle(r, false)}>Yes, delete for good</button>
              ) : (
                <button type="button" className="button-ghost danger small-button" disabled={busy} onClick={() => setSure(r)}>Delete</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
