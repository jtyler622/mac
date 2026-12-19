import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import ClipPlayer from "./ClipPlayer";
import "@/app/rooms/rooms.css";

type ClipRow = { id: string; storage_path: string; room_title: string; caption: string | null; trim_start: number; trim_end: number; created_at: string };

/** Sesh Room clips the host posted (never automatic: the host OKs each one). */
export default async function ProfileClips({ hostId, own }: { hostId: string; own: boolean }) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("room_clips")
    .select("id, storage_path, room_title, caption, trim_start, trim_end, created_at")
    .eq("host_id", hostId).eq("status", "posted")
    .order("created_at", { ascending: false }).limit(12);
  const clips = (data ?? []) as ClipRow[];
  if (clips.length === 0 && !own) return null;
  const { data: signed } = clips.length
    ? await supabase.storage.from("room-clips").createSignedUrls(clips.map((c) => c.storage_path), 3600)
    : { data: [] };
  const urlFor = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  return (
    <section className="profile-clips">
      <h2>Sesh Room Clips</h2>
      {clips.length === 0 ? (
        <p className="muted small">
          No clips yet. Clips from your <Link href="/rooms">Sesh Rooms</Link> show up here once you post them.
        </p>
      ) : (
        <ul className="clips-list">
          {clips.map((c) => (
            <li key={c.id} className="clip-card">
              {urlFor.get(c.storage_path) ? (
                <ClipPlayer src={urlFor.get(c.storage_path)!} start={c.trim_start} end={c.trim_end} label={`Clip from ${c.room_title}`} />
              ) : null}
              <p className="small"><strong>{c.room_title}</strong>{c.caption ? ` · ${c.caption}` : ""}</p>
            </li>
          ))}
        </ul>
      )}
      {own ? <Link href="/rooms/clips" className="small">Manage clips</Link> : null}
    </section>
  );
}
