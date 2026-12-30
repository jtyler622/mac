"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { isMembersOnly } from "@/lib/members-only";
import { onNeedAccount } from "./popups";

/**
 * "Hey there!" (JT, 2026-12-30): visitors can look at everything, and this pops up when they try to do something.
 * Buttons ask for it with needAccount(); links to members-only pages are caught here.
 */
export default function JoinPrompt() {
  const ref = useRef<HTMLDialogElement>(null);
  const [visitor, setVisitor] = useState(false);

  useEffect(() => {
    createClient().auth.getSession().then(({ data }) => setVisitor(!data.session), () => {});
    return onNeedAccount(() => { if (!ref.current?.open) ref.current?.showModal(); });
  }, []);

  useEffect(() => {
    if (!visitor) return;
    const onClick = (e: MouseEvent) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const link = (e.target as Element | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!link || link.origin !== window.location.origin || !isMembersOnly(link.pathname)) return;
      e.preventDefault(); // Next's links stay put when the click is already handled.
      ref.current?.showModal();
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, [visitor]);

  const close = () => ref.current?.close();
  return (
    <dialog ref={ref} className="notice-dialog nelly" aria-labelledby="join-title" aria-describedby="join-text">
      <span className="nelly-horse" aria-hidden="true">👋</span>
      <h2 id="join-title">Hey there!</h2>
      <p id="join-text">To join our cannabis community, make an account!</p>
      <Link href="/sign-up" className="button-primary" onClick={close}>Make an account</Link>
      <button type="button" className="button-ghost" onClick={close}>Keep looking around</button>
      <p className="muted small">Already have one? <Link href="/sign-in" onClick={close}>Sign in</Link></p>
    </dialog>
  );
}
