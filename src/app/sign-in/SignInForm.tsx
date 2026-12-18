"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import Link from "next/link";
import RobotCheck from "@/components/RobotCheck";
import SubmitButton from "@/components/SubmitButton";
import type { FormState } from "@/lib/forms";
import { signIn } from "./actions";

export default function SignInForm() {
  const [state, action] = useActionState<FormState, FormData>(signIn, {});
  const nextRef = useRef<HTMLInputElement>(null);
  const [linkNotice, setLinkNotice] = useState(false);

  useEffect(() => {
    // The confirm link was opened in another browser, or it expired.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLinkNotice(new URLSearchParams(window.location.search).get("link") === "expired");
  }, []);
  return (
    <form
      className="auth-form"
      action={action}
      onSubmit={() => {
        const next = new URLSearchParams(window.location.search).get("next");
        if (nextRef.current) nextRef.current.value = next ?? "/";
      }}
    >
      {linkNotice && (
        <p className="muted small">
          That link didn&apos;t sign you in. It may have expired or been opened in a different
          browser. If you clicked it, your email is confirmed, so sign in below.
        </p>
      )}
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" autoComplete="email" required defaultValue={state.values?.email} />
      </label>
      <label className="field">
        <span>Password</span>
        <input name="password" type="password" autoComplete="current-password" required />
      </label>
      <p className="small forgot-link"><Link href="/forgot-password">Forgot password?</Link></p>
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
