"use client";

import { useActionState } from "react";
import Link from "next/link";
import BirthdayFields from "@/components/BirthdayFields";
import RobotCheck from "@/components/RobotCheck";
import SubmitButton from "@/components/SubmitButton";
import type { FormState } from "@/lib/forms";
import { signUp } from "./actions";

export default function SignUpForm() {
  const [state, action] = useActionState<FormState, FormData>(signUp, {});
  const v = state.values ?? {};
  return (
    <form className="auth-form" action={action}>
      <label className="field">
        <span>Name</span>
        <input name="displayName" autoComplete="name" required maxLength={60} defaultValue={v.displayName} />
      </label>
      <label className="field">
        <span>Username</span>
        <input
          name="username"
          autoComplete="username"
          required
          pattern="[A-Za-z0-9_.]{3,24}"
          title="3 to 24 letters, numbers, dots or underscores"
          defaultValue={v.username}
        />
      </label>
      <fieldset className="field">
        <legend>Birthday</legend>
        <BirthdayFields defaults={v} />
      </fieldset>
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" autoComplete="email" required defaultValue={v.email} />
      </label>
      <label className="field">
        <span>Password</span>
        <input name="password" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <RobotCheck />
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <SubmitButton pendingText="Creating your account…">Create account</SubmitButton>
      <p className="muted small">
        Already have an account? <Link href="/sign-in">Sign in</Link>
      </p>
    </form>
  );
}
