"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import DispensaryPicker from "@/components/DispensaryPicker";
import { BRANDS } from "@/lib/brands";
import { createClient } from "@/lib/supabase/client";
import { MediaProblem, prepareMedia, type ReadyMedia } from "@/lib/post-media";
import { POST_BUCKET, postError, type PostTopic } from "@/lib/posts";
import TopicWaitDialog from "./TopicWaitDialog";

/** Minutes until this person can post in the topic again. The database has the final say, so a failed check reads as 0. */
async function minutesToWait(topicId: string) {
  const { data } = await createClient().rpc("post_topic_wait", { topic: Number(topicId) });
  return typeof data === "number" ? data : 0;
}

/** A 420Bot account an admin can post as. The list is empty for everyone else. */
export type BotAccount = { id: string; username: string };

/** Write a post. The topic is required; Brands and Dispo's can also name the exact one. */
export default function PostForm({ userId, bots, topics, startTopic, startAbout }: { userId: string; bots: BotAccount[]; topics: PostTopic[]; startTopic: number | null; startAbout: string }) {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const pickCount = useRef(0);
  const [topicId, setTopicId] = useState(startTopic ? String(startTopic) : "");
  const [about, setAbout] = useState(startAbout);
  const [place, setPlace] = useState("");
  const [postAs, setPostAs] = useState("");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [alt, setAlt] = useState("");
  const [media, setMedia] = useState<ReadyMedia | null>(null);
  const [checking, setChecking] = useState(false);
  const [mediaError, setMediaError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState<{ topic: string; minutes: number } | null>(null);
  const topicRef = useRef<HTMLSelectElement>(null);

  const topic = topics.find((t) => String(t.id) === topicId);
  const kind = topic?.kind;
  const ready = topicId !== "" && title.trim().length >= 3 && (body.trim() !== "" || media !== null) && !checking;

  const preview = useMemo(() => (media ? URL.createObjectURL(media.kind === "video" ? media.poster : media.file) : null), [media]);
  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  // Say so as soon as the topic is picked, before anyone writes a whole post.
  const topicName = topic?.name;
  useEffect(() => {
    if (!topicId || !topicName) return;
    let current = true;
    minutesToWait(topicId).then((minutes) => { if (current && minutes > 0) setWait({ topic: topicName, minutes }); });
    return () => { current = false; };
  }, [topicId, topicName]);

  /** Keeps everything they wrote and sends them back to pick another topic. */
  function closeWait() {
    setWait(null);
    setTopicId("");
    setAbout("");
    setPlace("");
    topicRef.current?.focus();
  }

  function clearMedia() {
    pickCount.current += 1; // a check still running on an older file is ignored
    setMedia(null);
    setChecking(false);
    setMediaError("");
    if (fileRef.current) fileRef.current.value = "";
  }

  async function choose(file: File | undefined) {
    if (!file) return;
    const mine = ++pickCount.current;
    setMedia(null);
    setMediaError("");
    setChecking(true);
    try {
      const done = await prepareMedia(file);
      if (mine === pickCount.current) setMedia(done);
    } catch (e) {
      if (mine === pickCount.current) setMediaError(e instanceof MediaProblem ? e.message : "We couldn't read that file. Try another one.");
    } finally {
      if (mine === pickCount.current) setChecking(false);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError("");
    const supabase = createClient();
    const files = supabase.storage.from(POST_BUCKET);
    const uploaded: string[] = [];
    const upload = async (blob: Blob, ext: string, contentType: string) => {
      const path = `${userId}/${crypto.randomUUID()}.${ext}`;
      const { error: e2 } = await files.upload(path, blob, { contentType, cacheControl: "31536000" });
      if (e2) throw new Error(postError(e2.message, "Your photo or video didn't upload."));
      uploaded.push(path);
      return path;
    };
    try {
      // Checked before uploading, so a big video isn't sent for nothing.
      const minutes = await minutesToWait(topicId);
      if (minutes > 0) {
        setWait({ topic: topicName ?? "this topic", minutes });
        setBusy(false);
        return;
      }
      let path: string | null = null;
      let poster: string | null = null;
      if (media?.kind === "photo") path = await upload(media.file, "jpg", "image/jpeg");
      if (media?.kind === "video") {
        poster = await upload(media.poster, "jpg", "image/jpeg");
        path = await upload(media.file, media.ext, media.file.type);
      }
      const { data, error: e3 } = await supabase.rpc(postAs ? "create_bot_post" : "create_post", {
        ...(postAs ? { as_account: postAs } : {}),
        topic: Number(topicId), post_title: title, post_body: body, about_name: about, about_where: place,
        kind: media?.kind ?? null, path, poster, alt,
      });
      if (e3 || !data) throw new Error(postError(e3?.message, "Your post didn't save. Try again."));
      // The site can keep this page in memory, so leave a blank form behind for the next post.
      setPostAs(""); setTopicId(""); setAbout(""); setPlace(""); setTitle(""); setBody(""); setAlt("");
      clearMedia();
      setBusy(false);
      router.push(`/posts/${data}`);
      router.refresh();
    } catch (err) {
      if (uploaded.length) await files.remove(uploaded).catch(() => null);
      setError(err instanceof Error ? err.message : "Your post didn't save. Try again.");
      setBusy(false);
    }
  }

  return (
    <>
    <form onSubmit={submit} className="post-form">
      {bots.length ? (
        <label className="post-field">
          <span>Post as <small>(only admins see this)</small></span>
          <select value={postAs} onChange={(e) => setPostAs(e.target.value)}>
            <option value="">Yourself</option>
            {bots.map((s) => <option key={s.id} value={s.id}>@{s.username}</option>)}
          </select>
        </label>
      ) : null}
      <label className="post-field">
        <span>Topic <small>(required)</small></span>
        <select ref={topicRef} value={topicId} required onChange={(e) => { setTopicId(e.target.value); setAbout(""); setPlace(""); }}>
          <option value="" disabled>Pick a topic</option>
          {topics.map((t) => <option key={t.id} value={t.id}>{t.name}{t.detail ? ` (${t.detail})` : ""}</option>)}
        </select>
      </label>

      {kind === "topic" && topic?.subtopics.length ? (
        <label className="post-field">
          <span>Sub-topic <small>(optional)</small></span>
          <select value={about} onChange={(e) => setAbout(e.target.value)}>
            <option value="">None</option>
            {topic.subtopics.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </label>
      ) : null}
      {kind === "brand" ? (
        <label className="post-field">
          <span>Which brand? <small>(optional)</small></span>
          <input value={about} maxLength={80} list="brand-names" onChange={(e) => setAbout(e.target.value)} placeholder="Start typing, e.g. Fernway" autoComplete="off" />
          <datalist id="brand-names">{BRANDS.map((b) => <option key={b} value={b} />)}</datalist>
        </label>
      ) : null}
      {kind === "dispensary" ? (
        <div className="post-field">
          <span>Which dispo? <small>(optional)</small></span>
          <DispensaryPicker
            value={about}
            state=""
            onChange={(name) => { setAbout(name); setPlace(""); }}
            onPick={(shop) => { setAbout(shop.name); setPlace([shop.city, shop.state].filter(Boolean).join(", ")); }}
          />
        </div>
      ) : null}

      <label className="post-field">
        <span>Title <small>(required)</small></span>
        <input value={title} maxLength={100} required minLength={3} onChange={(e) => setTitle(e.target.value)} />
      </label>

      <label className="post-field">
        <span>What&apos;s on your mind?</span>
        <textarea rows={5} value={body} maxLength={4000} onChange={(e) => setBody(e.target.value)} />
      </label>

      <div className="post-field">
        <label htmlFor="post-file">Photo or video <small>(videos up to 60 seconds)</small></label>
        <input ref={fileRef} id="post-file" type="file" accept="image/*,video/mp4,video/quicktime,video/webm" aria-describedby="post-file-note" onChange={(e) => choose(e.target.files?.[0])} />
        <p id="post-file-note" className="muted small">We remove the location your phone saves with it.</p>
        <p role="status" className={checking ? "small" : "sr-only"}>{checking ? "Getting it ready…" : media ? "Ready to post." : ""}</p>
        {mediaError ? <p className="form-error" role="alert">{mediaError}</p> : null}
        {preview ? (
          <div className="post-preview">
            <img src={preview} alt={media?.kind === "video" ? "First frame of your video" : "Your photo"} />
            <button type="button" className="link-button" onClick={clearMedia}>Remove</button>
          </div>
        ) : null}
      </div>
      {media ? (
        <label className="post-field">
          <span>Describe it for people who can&apos;t see it <small>(optional)</small></span>
          <input value={alt} maxLength={200} onChange={(e) => setAlt(e.target.value)} />
        </label>
      ) : null}

      {error ? <p className="form-error" role="alert">{error}</p> : null}
      <div className="form-actions">
        <Link href="/posts" className="button-ghost">Cancel</Link>
        <button type="submit" className="button-primary" disabled={!ready || busy}>{busy ? "Posting…" : "Post it"}</button>
      </div>
      <p className="muted small">Every post needs a topic, a title, and some words, a photo or a video.</p>
    </form>
    {wait ? <TopicWaitDialog topic={wait.topic} minutes={wait.minutes} onClose={closeWait} /> : null}
    </>
  );
}
