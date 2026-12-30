"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { needAccount } from "@/components/popups";
import { addToTry } from "@/app/try/actions";

/** The "+≡" icon from JT's sketch: a plus beside a short list. */
function ToTryIcon({ done }: { done: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false">
      {done ? (
        <path d="M2.5 12.5l3 3 5-6" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
      ) : (
        <path d="M6 7v10M1 12h10" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
      )}
      <path d="M14 8h8M14 12h8M14 16h8" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Circled "+≡": adds a strain to the viewer's List To Try. Visitors get the "Hey there!" pop-up instead.
 */
export default function ToTryButton({ strainId, strainName, onList, signedIn }: { strainId: number; strainName: string; onList: boolean; signedIn: boolean }) {
  const [added, setAdded] = useState(onList);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  if (!signedIn) {
    return (
      <button type="button" onClick={needAccount} className="to-try-button" aria-label={`Add ${strainName} to your List To Try`} title="Add to your List To Try">
        <ToTryIcon done={false} />
      </button>
    );
  }
  if (added) {
    return (
      <Link href="/try" className="to-try-button on" aria-label={`${strainName} is on your List To Try. Open the list`} title="On your List To Try">
        <ToTryIcon done />
      </Link>
    );
  }
  return (
    <>
      <button
        type="button"
        className="to-try-button"
        disabled={pending}
        aria-label={`Add ${strainName} to your List To Try`}
        title="Add to your List To Try"
        onClick={() =>
          start(async () => {
            const r = await addToTry(strainId);
            if (r.error) setError(r.error);
            else setAdded(true);
          })
        }
      >
        <ToTryIcon done={false} />
      </button>
      {error ? <span className="to-try-error" role="alert">{error}</span> : null}
    </>
  );
}
