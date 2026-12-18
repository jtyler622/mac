"use client";

import { useActionState, useState } from "react";
import BirthdayFields, { MONTHS } from "@/components/BirthdayFields";
import Link from "next/link";
import SubmitButton from "@/components/SubmitButton";
import type { Birthday } from "@/lib/age";
import type { FormState } from "@/lib/forms";
import { finishSignUp } from "./actions";

export default function WelcomeForm(props: {
  name: string;
  username: string;
  email: string;
  next: string;
  rememberedBirthday: Birthday | null;
}) {
  const [state, action] = useActionState<FormState, FormData>(finishSignUp, {});
  const [editBirthday, setEditBirthday] = useState(false);
  const v = state.values ?? {};
  const b = props.rememberedBirthday;
  const birthdayDefaults = b ? { month: String(b.month), day: String(b.day), year: String(b.year), ...v } : v;
  return (
    <form className="auth-form" action={action}>
      {props.email && <p className="muted small">Signed in with Google as {props.email}</p>}
      <label className="field">
        <span>Name</span>
        <input name="displayName" autoComplete="name" required maxLength={60} defaultValue={v.displayName ?? props.name} />
      </label>
      <label className="field">
        <span>Username</span>
        <input
          name="username"
          autoComplete="username"
          required
          pattern="[A-Za-z0-9_.]{3,24}"
          title="3 to 24 letters, numbers, dots or underscores"
          defaultValue={v.username ?? props.username}
        />
      </label>
      <fieldset className="field">
        <legend>Birthday</legend>
        {b && !editBirthday ? (
          <p className="remembered">
            {MONTHS[b.month - 1]} {b.day}, {b.year} <span className="muted small">(from your age check)</span>{" "}
            <button type="button" className="link-button" onClick={() => setEditBirthday(true)}>Change</button>
            <input type="hidden" name="month" value={b.month} />
            <input type="hidden" name="day" value={b.day} />
            <input type="hidden" name="year" value={b.year} />
          </p>
        ) : (
          <BirthdayFields defaults={birthdayDefaults} />
        )}
        <span className="muted small">Let&apos;s Sesh is for adults 21 and older. Google doesn&apos;t share your birthday with us.</span>
      </fieldset>
      <input type="hidden" name="next" value={props.next} />
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <p className="muted small">
        By finishing sign-up, you agree to our <Link href="/termsofservice">Terms of Service</Link> and{" "}
        <Link href="/privacy">Privacy Policy</Link>.
      </p>
      <SubmitButton pendingText="Finishing…">Finish sign-up</SubmitButton>
    </form>
  );
}
