"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type Ban = { banned_id: string; username: string; display_name: string; reason: string; room_title: string | null; created_at: string };
const REASON: Record<string, string> = {
  violent: "Violent/aggressive", racist: "Racist/discriminatory", spam: "Spamming",
  illegal_sale: "Promoting illegal sales", jerk: "Being a jerk", other: "Other",
};

/** Settings: people you've banned from your Sesh Rooms, with Unban. */
export default function RoomBans() {
  const [bans, setBans] = useState<Ban[] | null>(null);
  useEffect(() => {
    createClient().rpc("my_room_bans").then(({ data }) => setBans((data ?? []) as Ban[]));
  }, []);
  return (
    <section id="room-bans" className="card narrow" aria-labelledby="room-bans-title" style={{ marginTop: 24 }}>
      <h2 id="room-bans-title">People you&apos;ve banned from your Sesh Rooms</h2>
      {bans === null ? <p className="muted small">Loading…</p> : bans.length === 0 ? (
        <p className="muted small">Nobody. Bans you make in a Sesh Room show up here, and you can lift them any time.</p>
      ) : (
        <ul className="room-invite-list" style={{ maxHeight: "none" }}>
          {bans.map((b) => (
            <li key={b.banned_id} className="room-invite">
              <span>
                <strong>{b.display_name}</strong> <span className="muted small">@{b.username}</span>
                <span className="room-invite-fof">{REASON[b.reason] ?? b.reason}{b.room_title ? ` · in "${b.room_title}"` : ""}</span>
              </span>
              <button
                type="button"
                className="button-ghost small"
                onClick={async () => {
                  await createClient().rpc("lift_room_ban", { them: b.banned_id });
                  setBans((l) => (l ?? []).filter((x) => x.banned_id !== b.banned_id));
                }}
              >Unban</button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
