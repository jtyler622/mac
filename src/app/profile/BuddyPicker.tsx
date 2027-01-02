"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { pickBuddy } from "@/components/buddy/settings";

/** id is null for Dougy, who is everyone's. */
export type OwnedBuddy = { id: number | null; name: string; image_path: string };

/** The buddies a member has, as round faces. Tapping one puts that buddy on their page (JT, 2027-01-01). */
export default function BuddyPicker({ buddies, using }: { buddies: OwnedBuddy[]; using: number | null }) {
  const router = useRouter();
  const [picked, setPicked] = useState(using);
  const [note, setNote] = useState("");
  const [pending, start] = useTransition();

  function pick(buddy: OwnedBuddy) {
    if (pending) return;
    const before = picked;
    setPicked(buddy.id);
    setNote("");
    start(async () => {
      const ok = await pickBuddy(buddy.id, buddy.name).catch(() => false);
      if (!ok) setPicked(before);
      setNote(ok ? `${buddy.name} is on your page.` : "Couldn't change your buddy. Try again.");
      if (ok) router.refresh();
    });
  }

  return (
    <section className="card buddies-card" aria-labelledby="buddies-title">
      <header>
        <h2 id="buddies-title">Buddies</h2>
        <Link href="/points" className="small" aria-label="Find more buddies in Points Place">Find more</Link>
      </header>
      <ul className="buddy-faces">
        {buddies.map((b) => (
          <li key={b.name}>
            <button type="button" className="buddy-face" aria-pressed={picked === b.id} aria-disabled={pending} onClick={() => pick(b)}>
              {/* eslint-disable-next-line @next/next/no-img-element -- small local pictures */}
              <img src={b.image_path} alt="" width={64} height={64} />
              <span>{b.name}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="small" role="status">{note}</p>
    </section>
  );
}
