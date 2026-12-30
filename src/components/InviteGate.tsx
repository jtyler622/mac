"use client";

import { useActionState } from "react";
import Link from "next/link";
import { enterInvite } from "@/app/join/actions";
import SubmitButton from "@/components/SubmitButton";
import type { FormState } from "@/lib/forms";

/** Shown instead of the sign-up form to someone with no invite: ask a friend, or type a code. */
export default function InviteGate({ from }: { from: "sign-up" | "welcome" }) {
  const [state, action] = useActionState<FormState, FormData>(enterInvite, {});
  return (
    <div className="invite-gate">
      <p className="muted">
        Accounts are by invitation. Ask a friend who&apos;s already on Let&apos;s Sesh to send you their personal invite link,
        then open it to join.
      </p>
      <form className="auth-form" action={action}>
        <input type="hidden" name="from" value={from} />
        <label className="field">
          <span>Have an invite? Paste the link or type the code</span>
          <input name="invite" required maxLength={200} autoCapitalize="characters" autoComplete="off" spellCheck={false} defaultValue={state.values?.invite} />
        </label>
        {state.error && <p className="form-error" role="alert">{state.error}</p>}
        <SubmitButton pendingText="Checking…">Use my invite</SubmitButton>
      </form>
      {from === "welcome" ? (
        <form action="/auth/sign-out" method="post">
          <button type="submit" className="link-button">Not now, just look around</button>
        </form>
      ) : (
        <p className="muted small">
          <Link href="/feed">Just look around</Link> · Already have an account? <Link href="/sign-in">Sign in</Link>
        </p>
      )}
    </div>
  );
}
