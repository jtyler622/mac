"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import SubmitButton from "@/components/SubmitButton";
import type { FormState } from "@/lib/forms";
import { updateProfile } from "./actions";

type Avatar = { id: number; name: string; image_path: string };
type Current = { displayName: string; username: string; avatarId: number | null };

export default function EditProfileForm({ current, avatars }: { current: Current; avatars: Avatar[] }) {
  const [state, action] = useActionState<FormState, FormData>(updateProfile, {});
  const v = state.values;
  const [avatarId, setAvatarId] = useState<number | null>(v?.avatarId ? Number(v.avatarId) : current.avatarId);
  return (
    <form className="auth-form" action={action}>
      <label className="field">
        <span>Name</span>
        <input name="displayName" required maxLength={60} defaultValue={v?.displayName ?? current.displayName} />
      </label>
      <label className="field">
        <span>Username</span>
        <input
          name="username"
          required
          pattern="[A-Za-z0-9_.]{3,24}"
          title="3 to 24 letters, numbers, dots or underscores"
          defaultValue={v?.username ?? current.username}
        />
      </label>
      <fieldset className="field">
        <legend>Avatar</legend>
        <input type="hidden" name="avatarId" value={avatarId ?? ""} />
        <div className="avatars">
          {avatars.map((a) => (
            <button
              key={a.id}
              type="button"
              className={`avatar ${avatarId === a.id ? "selected" : ""}`}
              aria-pressed={avatarId === a.id}
              aria-label={a.name}
              onClick={() => setAvatarId(a.id)}
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- small local SVGs */}
              <img src={a.image_path} alt="" width={72} height={72} />
            </button>
          ))}
        </div>
      </fieldset>
      {state.error && <p className="form-error" role="alert">{state.error}</p>}
      <SubmitButton pendingText="Saving…">Save changes</SubmitButton>
      <p className="muted small">
        <Link href="/profile">Cancel</Link> · Want to change your consumption methods, feelings, activities, topics, strains or terpenes?{" "}
        <Link href="/onboarding">Change your picks</Link>
      </p>
    </form>
  );
}
