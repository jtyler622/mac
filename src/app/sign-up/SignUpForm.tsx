"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import BirthdayFields, { MONTHS } from "@/components/BirthdayFields";
import RobotCheck from "@/components/RobotCheck";
import SubmitButton from "@/components/SubmitButton";
import type { Birthday } from "@/lib/age";
import type { FormState } from "@/lib/forms";
import { signUp } from "./actions";

export default function SignUpForm({ rememberedBirthday }: { rememberedBirthday: Birthday | null }) {
  const [state, action] = useActionState<FormState, FormData>(signUp, {});
  const [editBirthday, setEditBirthday] = useState(false);
  const v = state.values ?? {};
  const b = rememberedBirthday;
  const birthdayDefaults = b
    ? { month: String(b.month), day: String(b.day), year: String(b.year), ...v }
    : v;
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
        {b && !editBirthday ? (
          <p className="remembered">
            {MONTHS[b.month - 1]} {b.day}, {b.year}{" "}
            <span className="muted small">(from your age check)</span>{" "}
            <button type="button" className="link-button" onClick={() => setEditBirthday(true)}>
              Change
            </button>
            <input type="hidden" name="month" value={b.month} />
            <input type="hidden" name="day" value={b.day} />
            <input type="hidden" name="year" value={b.year} />
          </p>
        ) : (
          <BirthdayFields defaults={birthdayDefaults} />
        )}
      </fieldset>
      <label className="field">
        <span>Email</span>
        <input name="email" type="email" autoComplete="email" required defaultValue={v.email} />
      </label>
      <label className="field">
        <span>Password</span>
        <input name="password" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <label className="field">
        <span>Confirm password</span>
        <input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <RobotCheck />
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <p className="muted small">
        By creating an account, you agree to our <Link href="/termsofservice">Terms of Service</Link> and{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>
      <SubmitButton pendingText="Creating your account…">Create account</SubmitButton>
      <p className="muted small">
        Already have an account? <Link href="/sign-in">Sign in</Link>
      </p>
    </form>
  );
}
