import { Suspense } from "react";
import Link from "next/link";
import ChatHelper from "./ChatHelper";
import ChatTip from "./ChatTip";
import SiteNav from "./SiteNav";
import AdSlot from "./AdSlot";
import NoticePopup from "./NoticePopup";

/** Top bar on every inside page. Visitors see a shorter menu that invites them to sign up. */
export default function SiteHeader() {
  return (
    <>
    <header className="site-header">
      <div className="header-start">
        {/* The chatbot lives in the top left corner (JT, 2026-12-26). The animated buddies move in here later. */}
        <Suspense fallback={<><span className="chat-fab" aria-hidden="true" /><span className="chat-ask" aria-hidden="true" /></>}>
          <ChatHelper />
        </Suspense>
        <Link href="/feed" className="brand">Let&apos;s Sesh</Link>
      </div>
      {/* SiteNav reads the current page to mark it in the menu, so it waits for the URL. */}
      <Suspense fallback={<nav aria-busy="true" aria-label="Main" className="site-nav" />}>
        <SiteNav />
      </Suspense>
    </header>
    <Suspense fallback={null}>
      <ChatTip />
    </Suspense>
    {/* Desktop ad slot: bottom left of the page, above the footer (hidden on phones and tablets). */}
    <AdSlot />
    <NoticePopup />
    </>
  );
}
