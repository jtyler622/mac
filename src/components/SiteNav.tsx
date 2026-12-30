"use client";

import { useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { turnOffPush } from "@/lib/push";
import FriendsPopup from "./FriendsPopup";

const MEMBER_LINKS = [
  { href: "/feed", label: "Feed" },
  { href: "/posts", label: "Posts" },
  { href: "/journal", label: "Journal" },
  { href: "/rooms", label: "Sesh Rooms" },
  { href: "/terpenes", label: "Terpenes" },
  { href: "/friends", label: "Friends" },
  { href: "/points", label: "Points Place" },
  { href: "/profile", label: "Profile" },
];
// "+ Log a strain" lives only on the Strain Journal, as its floating button (JT, 2026-12-17).
const VISITOR_LINKS = [
  { href: "/feed", label: "Feed" },
  { href: "/posts", label: "Posts" },
  { href: "/rooms", label: "Sesh Rooms" },
  { href: "/terpenes", label: "Terpenes" },
  { href: "/sign-in", label: "Sign in" },
];

// Moderators and admins also get "Reports" with how many are waiting. It's null for everyone else.
// Kept for a minute so clicking around doesn't ask again on every page.
let waiting: { at: number; count: Promise<number | null> } | undefined;
const reportsWaiting = () => {
  if (!waiting || Date.now() - waiting.at > 60_000) {
    waiting = { at: Date.now(), count: Promise.resolve(createClient().rpc("mod_open_count")).then(({ data }) => (typeof data === "number" ? data : null), () => null) };
  }
  return waiting.count;
};

/**
 * The site menu. Wide screens show it as one row; phones get a "Menu" cloud button
 * that opens the links as a panel of bubbles (see .site-nav in globals.css).
 */
export default function SiteNav() {
  // null until we know; the menu appears once the browser has checked the sign-in.
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [reports, setReports] = useState<number | null>(null);
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const panelId = useId();
  const toggleRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    createClient().auth.getSession().then(({ data }) => {
      setSignedIn(Boolean(data.session));
      if (data.session) reportsWaiting().then(setReports);
    }, () => setSignedIn(false));
  }, []);

  // Escape closes the phone menu and puts focus back on its button.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  // This device stops getting the person's notifications first (waiting 2 seconds at most), then signs out.
  async function signOut(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    await Promise.race([turnOffPush().catch(() => {}), new Promise((done) => setTimeout(done, 2000))]);
    form.submit();
  }

  if (signedIn === null) return <nav aria-busy="true" aria-label="Main" className="site-nav" />;

  const links = signedIn ? MEMBER_LINKS : VISITOR_LINKS;
  const isHere = (href: string) => pathname === href || pathname.startsWith(href + "/");

  return (
    <>
      <nav aria-label="Main" className={`site-nav${open ? " open" : ""}`}>
        <button
          ref={toggleRef}
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls={panelId}
          onClick={() => setOpen(!open)}
        >
          <span className="nav-toggle-icon" aria-hidden="true" />
          {open ? "Close" : "Menu"}
        </button>
        <ul id={panelId} className="nav-links">
          {links.map((l) => (
            <li key={l.href}>
              <Link href={l.href} onClick={() => setOpen(false)} aria-current={isHere(l.href) ? "page" : undefined}>{l.label}</Link>
            </li>
          ))}
          {reports !== null ? (
            <li>
              <Link href="/reports" onClick={() => setOpen(false)} aria-current={isHere("/reports") ? "page" : undefined}>Reports{reports ? ` (${reports})` : ""}</Link>
            </li>
          ) : null}
          {signedIn ? (
            <li>
              <form action="/auth/sign-out" method="post" onSubmit={signOut}>
                <button type="submit" className="link-button nav-signout">Sign out</button>
              </form>
            </li>
          ) : (
            <li>
              <Link href="/sign-up" className="nav-cta">Sign up</Link>
            </li>
          )}
        </ul>
      </nav>
      {signedIn && <FriendsPopup />}
    </>
  );
}
