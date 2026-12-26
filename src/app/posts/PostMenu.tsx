"use client";

import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { POST_BUCKET, postError, type Post } from "@/lib/posts";
import ReportDialog from "./ReportDialog";

/** The small arrow at the top right of a post: save, report, or delete (yours, or any for moderators). */
export default function PostMenu({ post, signedIn, staff = false }: { post: Post; signedIn: boolean; staff?: boolean }) {
  const [open, setOpen] = useState(false);
  const [saved, setSaved] = useState(post.saved);
  const [sure, setSure] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [error, setError] = useState("");
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const id = useId();
  const router = useRouter();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    const onDown = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onDown);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onDown);
    };
  }, [open]);

  const needAccount = () => router.push(`/sign-up?next=${encodeURIComponent(`/posts/${post.id}`)}`);

  async function save() {
    if (!signedIn) return needAccount();
    setBusy(true);
    const { error: e } = await createClient().rpc("save_post", { post: post.id, keep: !saved });
    if (e) setError(postError(e.message, "That didn't save. Try again."));
    else {
      setSaved(!saved);
      setError("");
    }
    setBusy(false);
  }

  async function remove() {
    setBusy(true);
    const supabase = createClient();
    const { data, error: e } = await supabase.rpc("delete_post", { post: post.id });
    if (e) {
      setBusy(false);
      return setError(postError(e.message, "We couldn't delete that. Try again."));
    }
    // The post is gone; its photo or video goes too.
    const files = (data ?? []) as string[];
    if (files.length) await supabase.storage.from(POST_BUCKET).remove(files).catch(() => null);
    // A full load, so the board can't show the deleted post from memory.
    window.location.assign("/posts");
  }

  return (
    <div className="post-menu" ref={box}>
      <button ref={button} type="button" className="post-menu-button" aria-expanded={open} aria-controls={id} aria-label={`Options for ${post.title}`} onClick={() => { setOpen(!open); setSure(false); }}>
        <span aria-hidden="true">▾</span>
      </button>
      <div id={id} className="post-menu-list" hidden={!open}>
        <button type="button" onClick={save} disabled={busy}>{saved ? "Unsave post" : "Save post"}</button>
        {!post.mine ? <button type="button" onClick={() => { if (!signedIn) return needAccount(); setOpen(false); setReporting(true); }}>Report post</button> : null}
        {post.mine || staff ? (
          sure
            ? <button type="button" className="danger" onClick={remove} disabled={busy}>{busy ? "Deleting…" : "Yes, delete it for good"}</button>
            : <button type="button" className="danger" onClick={() => setSure(true)}>Delete post</button>
        ) : null}
        {error ? <p className="form-error" role="alert">{error}</p> : null}
      </div>
      {reporting ? <ReportDialog postId={post.id} username={post.username} onClose={() => { setReporting(false); button.current?.focus(); }} /> : null}
    </div>
  );
}
