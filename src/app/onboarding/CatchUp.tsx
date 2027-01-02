"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

/** For someone who finished the setup on another device: refreshes this device's sign-in, then carries on. */
export default function CatchUp({ goTo }: { goTo: string }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    void createClient()
      .auth.refreshSession()
      .then(({ error }) => {
        if (error) setFailed(true);
        else window.location.replace(goTo);
      });
  }, [goTo]);
  return (
    <div className="gate-card wide">
      {failed ? (
        <>
          <p role="alert">We couldn&apos;t refresh your sign-in. Please sign in again.</p>
          <form action="/auth/sign-out" method="post"><button type="submit" className="button-primary">Sign out</button></form>
        </>
      ) : (
        <p className="muted" role="status">Loading…</p>
      )}
    </div>
  );
}
