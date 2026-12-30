"use client";

import { useState } from "react";
import { needAccount } from "@/components/popups";
import { createClient } from "@/lib/supabase/client";
import { CommentLike, useLikedComments } from "@/components/buddy/DougyLike";
import { postError, type PostComment, type TeamAccount } from "@/lib/posts";
import { PostByline } from "../PostCard";
import ReportDialog from "../ReportDialog";

export default function Comments({ postId, initial, signedIn, staff, team }: { postId: number; initial: PostComment[]; signedIn: boolean; staff: boolean; team: TeamAccount[] }) {
  const [comments, setComments] = useState(initial);
  const [text, setText] = useState("");
  const [commentAs, setCommentAs] = useState(""); // empty means yourself
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [posted, setPosted] = useState<number | null>(null); // their newest comment, until the page is left
  const liked = useLikedComments(signedIn ? comments.map((c) => c.id) : []);
  const [reporting, setReporting] = useState<PostComment | null>(null);

  async function reload() {
    const { data } = await createClient().rpc("post_comment_list", { post: postId });
    if (data) setComments(data as PostComment[]);
  }

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    const { data: newId, error: e2 } = commentAs
      ? await createClient().rpc("create_team_comment", { as_account: commentAs, post: postId, comment: text })
      : await createClient().rpc("add_post_comment", { post: postId, comment: text });
    if (e2) setError(postError(e2.message, "Your comment didn't post. Try again."));
    else {
      setText("");
      if (!commentAs) setPosted(Number(newId));
      await reload();
    }
    setBusy(false);
  }

  async function remove(id: number) {
    setError("");
    const { error: e } = await createClient().rpc("delete_post_comment", { comment_id: id });
    if (e) return setError(postError(e.message, "We couldn't delete that. Try again."));
    setComments((c) => c.filter((x) => x.id !== id));
  }

  return (
    <section id="comments" className="post-comments" aria-labelledby="comments-heading">
      <h2 id="comments-heading">Comments: {comments.length}</h2>
      {signedIn ? (
        <form onSubmit={send} className="comment-form">
          {team.length ? (
            <label className="comment-as">
              <span>Comment as <small>(only admins see this)</small></span>
              <select value={commentAs} onChange={(e) => setCommentAs(e.target.value)}>
                <option value="">Yourself</option>
                {team.map((t) => <option key={t.id} value={t.id}>@{t.username}</option>)}
              </select>
            </label>
          ) : null}
          <label htmlFor="comment" className="sr-only">Add a comment</label>
          <textarea id="comment" rows={2} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Add a comment" />
          <button type="submit" className="button-primary" disabled={busy || !text.trim()}>{busy ? "Posting…" : "Comment"}</button>
        </form>
      ) : (
        <button type="button" className="button-ghost" onClick={needAccount}>Add a comment</button>
      )}
      {error ? <p className="form-error" role="alert">{error}</p> : null}
      {comments.length === 0 ? <p className="muted">No comments yet.</p> : (
        <ul className="comment-list">
          {comments.map((c) => (
            <li key={c.id}>
              <PostByline username={c.username} avatar={c.avatar_path} at={c.created_at} />
              <p className="comment-body">{c.body}</p>
              <p className="comment-tools">
                {c.mine || liked.includes(Number(c.id)) ? <CommentLike id={Number(c.id)} liked={liked.includes(Number(c.id))} calls={liked.includes(Number(c.id)) && Number(c.id) === posted} /> : null}
                {c.mine || staff ? <button type="button" className="link-button" onClick={() => remove(c.id)} aria-label={`Delete comment by ${c.username}`}>Delete</button> : null}
                {signedIn && !c.mine ? <button type="button" className="link-button" onClick={() => setReporting(c)} aria-label={`Report comment by ${c.username}`}>Report</button> : null}
              </p>
            </li>
          ))}
        </ul>
      )}
      {reporting ? <ReportDialog postId={postId} commentId={reporting.id} username={reporting.username} onClose={() => setReporting(null)} /> : null}
    </section>
  );
}
