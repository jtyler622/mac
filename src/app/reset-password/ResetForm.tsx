"use client";

import { useActionState } from "react";
import SubmitButton from "@/components/SubmitButton";
import type { FormState } from "@/lib/forms";
import { setNewPassword } from "./actions";

export default function ResetForm() {
  const [state, action] = useActionState<FormState, FormData>(setNewPassword, {});
  return (
    <form className="auth-form" action={action}>
      <label className="field">
        <span>New password</span>
        <input name="password" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      <label className="field">
        <span>Confirm new password</span>
        <input name="confirmPassword" type="password" autoComplete="new-password" required minLength={8} />
      </label>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <SubmitButton pendingText="Saving…">Save new password</SubmitButton>
    </form>
  );
}
