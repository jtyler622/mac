"use client";

import { useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import Hearts from "@/components/Hearts";
import JointPointButton from "@/components/JointPointButton";
import { Face, formatShortDate, type LogCardData } from "@/components/LogCard";

/** "See notes" on Strain of the Week: every note people wrote on it, each with a Joint Point. */
export default function StrainNotes({ strainId, count, myId }: { strainId: number; count: number; myId: string | null }) {
  const [notes, setNotes] = useState<LogCardData[] | null>(null);
  const [open, setOpen] = useState(false);

  async function toggle() {
    if (!open && notes === null) {
      const { data } = await createClient().rpc("strain_notes", { strain: strainId, max_results: 50 });
      setNotes((data ?? []) as LogCardData[]);
    }
    setOpen(!open);
  }

  if (count === 0) return <p className="muted small">No notes on this strain yet.</p>;
  return (
    <div className="sotw-notes">
      <button type="button" className="button-ghost" onClick={toggle} aria-expanded={open}>
        {open ? "Hide notes" : `See ${count} note${count === 1 ? "" : "s"}`}
      </button>
      {open && notes && (
        <ul>
          {notes.map((n) => (
            <li key={n.log_id}>
              <Link href={n.user_id === myId ? "/profile" : `/u/${n.username}`} className="note-who">
                <Face path={n.avatar_path} name={n.display_name} size={32} />
                <strong>{n.display_name}</strong>
                <span className="muted small">{formatShortDate(n.logged_on)}</span>
              </Link>
              <Hearts value={n.hearts} />
              <p className="notes">“{n.notes}”</p>
              <JointPointButton logId={n.log_id} count={n.joint_points} given={n.given_by_me} own={n.user_id === myId} dougy={n.dougy} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
