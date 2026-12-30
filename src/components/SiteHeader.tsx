import { Suspense } from "react";
import Link from "next/link";
import ChatHelper from "./ChatHelper";
import ChatTip from "./ChatTip";
import SiteNav from "./SiteNav";
import AdSlot from "./AdSlot";
import NoticePopup from "./NoticePopup";
import CheckInPrompt from "./CheckInPrompt";
import JoinPrompt from "./JoinPrompt";
import BrandCloud from "./BrandCloud";
import Buddy from "./buddy/Buddy";

/** Top bar on every inside page. Visitors see a shorter menu that invites them to sign up. */
export default function SiteHeader() {
  return (
    <>
    <header className="site-header">
      <Link href="/feed" className="brand"><BrandCloud /></Link>
      {/* SiteNav reads the current page to mark it in the menu, so it waits for the URL. */}
      <Suspense fallback={<nav aria-busy="true" aria-label="Main" className="site-nav" />}>
        <SiteNav />
      </Suspense>
    </header>
    {/* The chatbot floats on the page, top left under the bar (JT, 2026-12-26). */}
    <div className="chat-corner">
      <Suspense fallback={<><span className="chat-fab" aria-hidden="true" /><span className="chat-ask" aria-hidden="true" /></>}>
        <ChatHelper />
      </Suspense>
    </div>
    <Suspense fallback={null}>
      <ChatTip />
    </Suspense>
    {/* Desktop ad slot: bottom left of the page, above the footer (hidden on phones and tablets). */}
    <AdSlot />
    <NoticePopup />
    <JoinPrompt />
    <Suspense fallback={null}>
      <CheckInPrompt />
    </Suspense>
    {/* Dougy walks and climbs the page's edges (JT, 2026-12-30). */}
    <Suspense fallback={null}>
      <Buddy />
    </Suspense>
    </>
  );
}
