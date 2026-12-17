"use client";

import { useActionState, useRef } from "react";
import Link from "next/link";
import RobotCheck from "@/components/RobotCheck";
import SubmitButton from "@/components/SubmitButton";
import type { FormState } from "@/lib/forms";
import { signIn } from "./actions";

export default function SignInForm() {
  const [state, action] = useActionState<FormState, FormData>(signIn, {});
  const nextRef = useRef<HTMLInputElement>(null);
  return (
    <form
      className="auth-form"
      action={action}
      onSubmit={() => {
        const next = new URLSearchParams(window.location.search).get("next");
        if (nextRef.current) nextRef.current.value = next ?? "/";
      }}
    >
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      </label>
      <label className="field">
        <span>Password</span>
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <input ref={nextRef} type="hidden" name="next" defaultValue="/" />
      <RobotCheck />
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <SubmitButton pendingText="Signing in…">Sign in</SubmitButton>
      <p className="muted small">
        New here? <Link href="/sign-up">Create an account</Link>
      </p>
    </form>
  );
}
