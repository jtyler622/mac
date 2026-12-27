"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { SupabaseClient } from "@supabase/supabase-js";
import JointIcon from "@/components/JointIcon";

type Q = { question: string; step: number; total: number; next_at: string };

/**
 * JT 2026-12-27: a question for the room's topic sits at the top of the live sesh and changes every
 * 5 minutes. Everyone sees the same one. Anyone can spend 5 Joint Points to move the room on.
 * The questions live in the room_questions table, so more can be added in Supabase.
 */
export default function RoomQuestion({ supabase, roomId, topicId }: { supabase: SupabaseClient; roomId: string; topicId: number }) {
  const [q, setQ] = useState<Q | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ need?: number; error?: string } | null>(null);
  const [tick, setTick] = useState(0);

  // Reload when the topic changes, when the 5 minutes are up, and when anyone skips (the room row changes).
  useEffect(() => {
    let live = true;
    supabase.rpc("room_question", { room: roomId }).then(({ data }) => {
      if (live) setQ(((data ?? []) as Q[])[0] ?? null);
    });
    return () => { live = false; };
  }, [supabase, roomId, topicId, tick]);

  useEffect(() => {
    let stopped = false;
    const ch = supabase
      .channel(`room-question-${roomId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sesh_rooms", filter: `id=eq.${roomId}` }, () => {
        if (!stopped) setTick((n) => n + 1);
      })
      .subscribe();
    return () => { stopped = true; supabase.removeChannel(ch); };
  }, [supabase, roomId]);

  useEffect(() => {
    if (!q) return;
    const wait = Math.min(Math.max(1_000, new Date(q.next_at).getTime() - Date.now() + 500), 5 * 60_000 + 1_000);
    const t = setTimeout(() => setTick((n) => n + 1), wait);
    return () => clearTimeout(t);
  }, [q]);

  // The "Need 3 more" note goes away on its own.
  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(null), 8_000);
    return () => clearTimeout(t);
  }, [note]);

  async function skip() {
    if (!q || busy) return;
    setBusy(true);
    setNote(null);
    const { data, error } = await supabase.rpc("skip_room_question", { room: roomId, seen_step: q.step });
    setBusy(false);
    if (error) { setNote({ error: error.message }); return; }
    const r = String(data);
    if (r.startsWith("short:")) setNote({ need: Number(r.slice(6)) });
    setTick((n) => n + 1);
  }

  if (!q) return null;
  return (
    <div className="sr-question">
      <p className="sr-question-text" aria-live="polite">
        <span className="sr-question-label">Question:</span> {q.question}
      </p>
      <button
        type="button"
        className="sr-question-next"
        onClick={skip}
        disabled={busy}
        aria-label="Next question for everyone, 5 Joint Points"
        title="Next question for everyone"
      >
        <span aria-hidden="true">→</span>
        <span className="sr-question-price" aria-hidden="true"><JointIcon /> 5 JP</span>
      </button>
      {note?.need ? (
        <p className="sr-question-note" role="status">
          Need {note.need} more. <Link href="/points">Points Place</Link>
        </p>
      ) : note?.error ? (
        <p className="sr-question-note" role="alert">{note.error}</p>
      ) : null}
    </div>
  );
}
