"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

/** The short bar at the top left: Last Page, Search, See Popular (Random Chat was dropped, JT 2026-12-18). */
export default function RoomTools({ q = "", sort = "popular", inRoom = false }: { q?: string; sort?: string; inRoom?: boolean }) {
  const router = useRouter();
  const [searching, setSearching] = useState(Boolean(q));
  const [text, setText] = useState(q);

  return (
    <div className="room-tools" role="toolbar" aria-label="Sesh Room tools">
      <button type="button" className="room-tool" onClick={() => router.back()}>← Last Page</button>
      {searching ? (
        <form
          className="room-search"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            router.push(text.trim() ? `/rooms?q=${encodeURIComponent(text.trim())}` : "/rooms");
          }}
        >
          <label className="sr-only" htmlFor="room-search">Search Sesh Rooms</label>
          <input id="room-search" type="search" value={text} autoFocus onChange={(e) => setText(e.target.value)} placeholder="Title, topic or host" />
          <button type="submit" className="room-tool">Search</button>
        </form>
      ) : (
        <button type="button" className="room-tool" onClick={() => setSearching(true)}>🔍 Search</button>
      )}
      {inRoom || sort !== "popular" ? (
        <Link href="/rooms?sort=popular" className="room-tool">🔥 See Popular</Link>
      ) : (
        <Link href="/rooms?sort=new" className="room-tool">🆕 See Newest</Link>
      )}
    </div>
  );
}
