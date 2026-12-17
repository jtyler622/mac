"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import FriendsPopup from "./FriendsPopup";

export default function SiteNav() {
  // null until we know; the menu appears once the browser has checked the sign-in.
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => {
    createClient().auth.getSession().then(({ data }) => setSignedIn(Boolean(data.session)), () => setSignedIn(false));
  }, []);

  if (signedIn === null) return <nav aria-busy="true" />;
  if (!signedIn) {
    return (
      <nav>
        <Link href="/feed">Feed</Link>
        <Link href="/terpenes">Terpenes</Link>
        <Link href="/journal/new">+ Log a strain</Link>
        <Link href="/sign-in">Sign in</Link>
        <Link href="/sign-up" className="nav-cta">Sign up</Link>
      </nav>
    );
  }
  return (
    <>
      <nav>
        <Link href="/feed">Feed</Link>
        <Link href="/journal">Journal</Link>
        <Link href="/terpenes">Terpenes</Link>
        <Link href="/try">To Try</Link>
        <Link href="/friends">Friends</Link>
        <Link href="/points">Points Place</Link>
        <Link href="/profile">Profile</Link>
        <form action="/auth/sign-out" method="post">
          <button type="submit" className="link-button">Sign out</button>
        </form>
      </nav>
      <FriendsPopup />
    </>
  );
}
