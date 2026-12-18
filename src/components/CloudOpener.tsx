"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Wraps a compact strain cloud. Clicking the cloud (not a link or button inside
 * it), or pressing its strain name, opens the full cloud over the whole screen
 * (JT, 2026-12-18). It's a real modal dialog: Esc, the ✕ button or a click
 * outside the cloud closes it, and focus goes back to where it was.
 */
export default function CloudOpener({ label, full, children }: { label: string; full: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const d = dialog.current;
    if (open && d && !d.open) d.showModal();
  }, [open]);

  function onClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target as HTMLElement;
    if (target.closest("[data-open]")) {
      setOpen(true);
      return;
    }
    // Links and buttons inside the cloud (Joint Point, @mentions, profiles) keep working.
    if (target.closest("a, button, input, textarea, select, label, [role=button]")) return;
    // Don't open when someone is selecting text to copy it.
    if (window.getSelection()?.toString()) return;
    setOpen(true);
  }

  return (
    <div className="cloud-open" onClick={onClick}>
      {children}
      {open && (
        <dialog
          ref={dialog}
          className="cloud-dialog"
          aria-label={label}
          onClose={() => setOpen(false)}
          onClick={(e) => {
            e.stopPropagation();
            // A click on the backdrop (the dialog itself, outside the cloud) closes it.
            if (e.target === e.currentTarget) dialog.current?.close();
          }}
        >
          <button type="button" className="cloud-dialog-close" onClick={() => dialog.current?.close()} aria-label="Close">
            ✕
          </button>
          <div className="cloud-dialog-inner">{full}</div>
        </dialog>
      )}
    </div>
  );
}
