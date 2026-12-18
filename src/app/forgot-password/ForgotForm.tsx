"use client";

import { useActionState } from "react";
import Link from "next/link";
import RobotCheck from "@/components/RobotCheck";
import SubmitButton from "@/components/SubmitButton";
import type { FormState } from "@/lib/forms";
import { sendResetLink } from "./actions";

export default function ForgotForm() {
  const [state, action] = useActionState<FormState & { sent?: boolean }, FormData>(sendResetLink, {});
  if (state.sent) {
    return (
      <div className="auth-form" role="status">
        <p>
          If <strong>{state.values?.email}</strong> has a Let&apos;s Sesh account, a link to choose a new password is on its way.
          Check your inbox (and spam).
        </p>
        <p className="muted small"><Link href="/sign-in">Back to sign in</Link></p>
      </div>
    );
  }
  return (
    <form className="auth-form" action={action}>
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      </label>
      <RobotCheck />
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <SubmitButton pendingText="Sending…">Email me a reset link</SubmitButton>
      <p className="muted small"><Link href="/sign-in">Back to sign in</Link></p>
    </form>
  );
}
