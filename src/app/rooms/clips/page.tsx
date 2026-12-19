import type { Metadata } from "next";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import SiteHeader from "@/components/SiteHeader";
import { createClient } from "@/lib/supabase/server";
import ClipReview, { type ReviewClip } from "./ClipReview";
import "../rooms.css";

export const metadata: Metadata = { title: "Clips | Sesh Rooms" };

export default function ClipsPage() {
  return (
    <>
      <SiteHeader />
      <main className="page">
        <Suspense fallback={<p className="muted">Loading clips…</p>}>
          <Clips />
        </Suspense>
      </main>
    </>
  );
}

async function Clips() {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims) redirect("/sign-in?next=/rooms/clips");
  const me = auth.claims.sub as string;
  const { data } = await supabase
    .from("room_clips")
    .select("id, host_id, clipper_id, storage_path, room_title, caption, trim_start, trim_end, status, created_at, profiles!room_clips_clipper_id_fkey(username)")
    .or(`host_id.eq.${me},clipper_id.eq.${me}`)
    .neq("status", "tossed")
    .order("created_at", { ascending: false })
    .limit(60);
  const rows = (data ?? []) as unknown as (Omit<ReviewClip, "url" | "clipper"> & { profiles: { username: string } | null })[];
  const { data: signed } = rows.length
    ? await supabase.storage.from("room-clips").createSignedUrls(rows.map((c) => c.storage_path), 3600)
    : { data: [] };
  const urlFor = new Map((signed ?? []).map((s) => [s.path, s.signedUrl]));
  const clips: ReviewClip[] = rows.map((r) => ({ ...r, clipper: r.profiles?.username ?? "someone", url: urlFor.get(r.storage_path) ?? null }));
  return <ClipReview me={me} clips={clips} />;
}
