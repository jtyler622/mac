"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import "./side-drawer.css";

/**
 * The open-and-close side bar from JT's 420 Hub wireframes ("Your Topics"). Shared: Sesh Rooms use it
 * for friends online, the Posts page for topics.
 * Desktop: sits on the left edge and folds down to a small tab; remembers open/closed per storageKey.
 * Phone (under 900px): always starts closed, slides over the page; Esc, ✕ or a tap on the backdrop
 * closes it and focus goes back to the tab.
 */
export default function SideDrawer({ title, tabLabel, badge, storageKey, defaultOpen = false, children }: {
  /** Heading inside the panel, e.g. "Topics" or "Friends online". */
  title: string;
  /** Text on the closed tab (defaults to title). */
  tabLabel?: string;
  /** Optional count shown on the tab. */
  badge?: number | null;
  /** Remembers open or closed per page type. */
  storageKey: string;
  /** Desktop only; phones always start closed. */
  defaultOpen?: boolean;
  children: React.ReactNode;
}) {
  const id = useId();
  const tabRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);

  // Decide the starting state after the first render, so the server and browser HTML match.
  useEffect(() => {
    const desktop = window.matchMedia("(min-width: 900px)").matches;
    const saved = window.localStorage.getItem(`drawer:${storageKey}`);
    const start = desktop && (saved === null ? defaultOpen : saved === "1");
    if (start) queueMicrotask(() => setOpen(true));
  }, [storageKey, defaultOpen]);

  const set = useCallback((v: boolean, refocus = false) => {
    setOpen(v);
    if (window.matchMedia("(min-width: 900px)").matches) window.localStorage.setItem(`drawer:${storageKey}`, v ? "1" : "0");
    if (!v && refocus) tabRef.current?.focus();
  }, [storageKey]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") set(false, true); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, set]);

  return (
    <aside className={`side-drawer${open ? " open" : ""}`} aria-label={title}>
      {open ? <button type="button" className="side-drawer-backdrop" aria-label={`Close ${title}`} tabIndex={-1} onClick={() => set(false, true)} /> : null}
      <button
        ref={tabRef}
        type="button"
        className="side-drawer-tab"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => set(!open)}
      >
        <span>{tabLabel ?? title}</span>
        {badge ? <span className="side-drawer-badge"><span className="sr-only">, </span>{badge}</span> : null}
        <span aria-hidden="true" className="side-drawer-arrow">{open ? "‹" : "›"}</span>
      </button>
      <div id={id} className="side-drawer-panel" hidden={!open}>
        <div className="side-drawer-head">
          <h2>{title}</h2>
          <button type="button" className="side-drawer-x" aria-label={`Close ${title}`} onClick={() => set(false, true)}>✕</button>
        </div>
        <div className="side-drawer-body">{children}</div>
      </div>
    </aside>
  );
}
