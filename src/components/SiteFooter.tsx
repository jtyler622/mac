"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { BUDDIES, setBuddyHidden, setBuddyStay, useBuddy, useBuddyHidden, useBuddyStay } from "./buddy/settings";

// Sits at the very bottom of every page but invites, on desktop and phone.
export default function SiteFooter() {
  return <Suspense fallback={null}><Footer /></Suspense>;
}

function Footer() {
  const buddyHidden = useBuddyHidden();
  const buddyStays = useBuddyStay();
  const { name } = BUDDIES[useBuddy() ?? "dougy"];
  // Personal invite pages say nothing about cannabis, even in the page source (JT, 2026-12-30).
  if (usePathname().startsWith("/join/")) return null;
  return (
    <footer className="site-footer">
      <nav aria-label="Legal">
        <Link href="/privacy">Privacy Policy</Link> · <Link href="/termsofservice">Terms of Service</Link> ·{" "}
        <Link href="/disclaimer">Disclaimer</Link> · <Link href="/contact">Contact Us</Link>
      </nav>
      <p>For adults 21+. Let&apos;s Sesh doesn&apos;t sell cannabis.</p>
      {/* The buddy moves for everyone, so there's always a still place to stop them. */}
      {buddyHidden !== null && (
        <p className={`footer-buddy${buddyStays && !buddyHidden ? " stays" : ""}`}>
          {!buddyHidden && <button type="button" className="link-button" onClick={() => setBuddyStay(!buddyStays)}>{buddyStays ? `Let ${name} move` : `Make ${name} stay put`}</button>}
          <button type="button" className="link-button" onClick={() => setBuddyHidden(!buddyHidden)}>{buddyHidden ? `Bring ${name} back` : `Hide ${name}`}</button>
        </p>
      )}
    </footer>
  );
}
