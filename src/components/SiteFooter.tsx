"use client";

import { Suspense } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { setBuddyHidden, useBuddyHidden } from "./buddy/settings";

// Sits at the very bottom of every page but invites, on desktop and phone.
export default function SiteFooter() {
  return <Suspense fallback={null}><Footer /></Suspense>;
}

function Footer() {
  const buddyHidden = useBuddyHidden();
  // Personal invite pages say nothing about cannabis, even in the page source (JT, 2026-12-30).
  if (usePathname().startsWith("/join/")) return null;
  return (
    <footer className="site-footer">
      <nav aria-label="Legal">
        <Link href="/privacy">Privacy Policy</Link> · <Link href="/termsofservice">Terms of Service</Link> ·{" "}
        <Link href="/disclaimer">Disclaimer</Link>
      </nav>
      <p>For adults 21+. Let&apos;s Sesh doesn&apos;t sell cannabis.</p>
      {buddyHidden && <p><button type="button" className="link-button" onClick={() => setBuddyHidden(false)}>Bring Dougy back</button></p>}
    </footer>
  );
}
