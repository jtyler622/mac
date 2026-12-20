import { Suspense } from "react";
import Link from "next/link";
import SiteNav from "./SiteNav";
import AdSlot from "./AdSlot";
import NoticePopup from "./NoticePopup";

/** Top bar on every inside page. Visitors see a shorter menu that invites them to sign up. */
export default function SiteHeader() {
  return (
    <>
    <header className="site-header">
      <Link href="/feed" className="brand">Let&apos;s Sesh</Link>
      {/* SiteNav reads the current page to mark it in the menu, so it waits for the URL. */}
      <Suspense fallback={<nav aria-busy="true" aria-label="Main" className="site-nav" />}>
        <SiteNav />
      </Suspense>
    </header>
    {/* Desktop ad slot: bottom left of the page, above the footer (hidden on phones and tablets). */}
    <AdSlot />
    <NoticePopup />
    </>
  );
}
