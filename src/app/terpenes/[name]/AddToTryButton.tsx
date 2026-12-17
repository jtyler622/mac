"use client";

import { useState, useTransition } from "react";
import { addToTry } from "@/app/try/actions";

export default function AddToTryButton({ strainId, added }: { strainId: number; added: boolean }) {
  const [done, setDone] = useState(added);
  const [pending, start] = useTransition();
  if (done) return <small className="muted">✓ on your To Try list</small>;
  return (
    <button
      type="button"
      className="link-button small"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await addToTry(strainId);
          if (!r.error) setDone(true);
        })
      }
    >
      + To Try
    </button>
  );
}
