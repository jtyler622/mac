"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { STANDOUT } from "@/lib/ai/faq";
import { askChat } from "./popups";

/** The question the chatbot points out on a page. Add a page here to give it one. */
const TIPS: Record<string, string> = { "/terpenes": STANDOUT.ask };
const KEY = "sesh-tip-";

/**
 * A speech bubble that pops out under the chatbot's circle while the circle bounces (see .chat-tip in chat-helper.css).
 * It has its own row, so it never covers the page. Once used or closed, it stays away until the next visit.
 */
export default function ChatTip() {
  const pathname = usePathname();
  const question = TIPS[pathname];
  const [shownOn, setShownOn] = useState<string | null>(null);

  useEffect(() => {
    if (!question) return;
    try {
      if (sessionStorage.getItem(KEY + pathname)) return;
    } catch {} // private browsing can block storage; the tip simply shows again
    const wait = setTimeout(() => setShownOn(pathname), 900);
    return () => clearTimeout(wait);
  }, [pathname, question]);

  if (!question || shownOn !== pathname) return null;

  function done() {
    setShownOn(null);
    try {
      sessionStorage.setItem(KEY + pathname, "1");
    } catch {}
  }

  return (
    <aside className="chat-tip" aria-label="A question from the Sesh Helper">
      <div className="chat-tip-bubble">
        <button
          type="button"
          className="chat-tip-ask"
          onClick={() => {
            done();
            askChat(question);
          }}
        >
          {question}
        </button>
        <button type="button" className="chat-tip-close" aria-label="Hide this question" onClick={done}>×</button>
      </div>
    </aside>
  );
}
