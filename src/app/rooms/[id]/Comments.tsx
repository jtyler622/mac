"use client";

import JointIcon from "@/components/JointIcon";
import UserHigh from "@/components/UserHigh";
import { useEffect, useMemo, useRef, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { hideComment, postComment, toggleLike } from "../actions";
import type { CommentRow } from "./SeshRoom";

/**
 * The comments bar under the video. Every comment is a cloud sized by its length, with a joint icon on the
 * right that shows the count in front of it. 2+ likes float the comment to the top of the room (Floaters).
 */
export default function Comments({ roomId, me, isHost, canPost, initial, initialLiked }: {
  roomId: string;
  me: string;
  isHost: boolean;
  canPost: boolean;
  initial: CommentRow[];
  initialLiked: number[];
}) {
  const supabase = useMemo(() => createClient(), []);
  const [comments, setComments] = useState<CommentRow[]>(initial);
  const [liked, setLiked] = useState<Set<number>>(new Set(initialLiked));
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const [sending, setSending] = useState(false);
  const listRef = useRef<HTMLOListElement>(null);
  const stickToBottom = useRef(true);

  useEffect(() => {
    const ch = supabase
      .channel(`comments-${roomId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "room_comments", filter: `room_id=eq.${roomId}` }, (p) => {
        const c = p.new as CommentRow & { hidden: boolean };
        if (!c.hidden) setComments((list) => (list.some((x) => x.id === c.id) ? list : [...list, c].slice(-200)));
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "room_comments", filter: `room_id=eq.${roomId}` }, (p) => {
        const c = p.new as CommentRow & { hidden: boolean };
        setComments((list) => (c.hidden ? list.filter((x) => x.id !== c.id) : list.map((x) => (x.id === c.id ? { ...x, likes: c.likes, floated_at: c.floated_at } : x))));
      })
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [supabase, roomId]);

  // Stay pinned to the newest comment unless the person scrolled up to read.
  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [comments]);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setErr("");
    const r = await postComment(roomId, body);
    setSending(false);
    if ("error" in r) setErr(r.error);
    else {
      setText("");
      stickToBottom.current = true;
    }
  };

  const like = async (c: CommentRow) => {
    const was = liked.has(c.id);
    setLiked((s) => { const n = new Set(s); if (was) n.delete(c.id); else n.add(c.id); return n; });
    const r = await toggleLike(c.id);
    if ("error" in r) {
      setErr(r.error);
      setLiked((s) => { const n = new Set(s); if (was) n.add(c.id); else n.delete(c.id); return n; });
    } else {
      setComments((list) => list.map((x) => (x.id === c.id ? { ...x, likes: r.likes } : x)));
    }
  };

  const last = comments[comments.length - 1];

  return (
    <section className="sr-comments" aria-label="Comments">
      {/* ✂️ Clip (drawn here by the stage once you've joined), for everyone in the room. */}
      <div className="sr-chat-tools" id="sr-chat-tools" />
      {/* Phones held sideways show only the newest comment over the video. */}
      {last ? <p className="sr-latest" aria-hidden="true"><strong>{last.username}:</strong> {last.body}</p> : null}
      <ol
        ref={listRef}
        className="sr-comment-list"
        aria-live="polite"
        onScroll={(e) => {
          const el = e.currentTarget;
          stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
      >
        {comments.length === 0 ? <li className="muted small sr-no-comments">No comments yet. Say hi!</li> : null}
        {comments.map((c) => (
          <li key={c.id} className={`comment-cloud${c.body.length > 120 ? " long" : c.body.length < 25 ? " short" : ""}${c.user_id === me ? " mine" : ""}`}>
            <span className="comment-text">
              <strong>{c.username}<UserHigh username={c.username} />:</strong> {c.body}
            </span>
            <button
              type="button"
              className={`comment-like${liked.has(c.id) ? " on" : ""}`}
              aria-pressed={liked.has(c.id)}
              aria-label={`Give ${c.username}'s comment a Joint Point (${c.likes})`}
              disabled={c.user_id === me || !canPost}
              onClick={() => like(c)}
            >
              {c.likes > 0 ? <span className="comment-like-n">{c.likes}</span> : null}<JointIcon lit={liked.has(c.id)} />
            </button>
            {isHost && c.user_id !== me ? (
              <button type="button" className="comment-hide" aria-label={`Hide ${c.username}'s comment`} title="Hide" onClick={() => hideComment(c.id)}>✕</button>
            ) : null}
          </li>
        ))}
      </ol>
      {canPost ? (
        <form className="sr-comment-form" onSubmit={send}>
          <label className="sr-only" htmlFor="sr-comment">Write a comment</label>
          <input id="sr-comment" value={text} maxLength={300} onChange={(e) => setText(e.target.value)} placeholder="Say something…" autoComplete="off" />
          <button type="submit" className="button-primary" disabled={!text.trim() || sending}>Send</button>
          {err ? <p className="age-error sr-comment-err" role="alert">{err}</p> : null}
        </form>
      ) : null}
    </section>
  );
}
