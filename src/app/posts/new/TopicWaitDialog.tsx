"use client";

import { useEffect, useRef } from "react";

/** JT's "Woah, Nelly!" pop-up: one post per topic at a time. What they wrote stays in the form. */
export default function TopicWaitDialog({ topic, minutes, onClose }: { topic: string; minutes: number; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);

  return (
    <dialog ref={ref} className="notice-dialog nelly" aria-labelledby="nelly-title" aria-describedby="nelly-text" onClose={onClose}>
      <span className="nelly-horse" aria-hidden="true">🐴</span>
      <h2 id="nelly-title">Woah, Nelly!</h2>
      <div id="nelly-text">
        <p>You just posted here. Try posting on a new topic and come back here in a bit.</p>
        <p className="muted small">{topic} opens back up for you in about {minutes} {minutes === 1 ? "minute" : "minutes"}. Anything you wrote is still here.</p>
      </div>
      <button type="button" className="button-primary" onClick={() => ref.current?.close()}>Pick a new topic</button>
    </dialog>
  );
}
