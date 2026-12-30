"use client";

import { useActionState } from "react";
import Link from "next/link";
import { enterInvite } from "@/app/join/actions";
import SubmitButton from "@/components/SubmitButton";
import type { FormState } from "@/lib/forms";
import { Pacifico } from "next/font/google";
import "./invite-gate.css";

const script = Pacifico({ weight: "400", subsets: ["latin"] });

/** Dougy holding on to the side of a cloud, with friends. dougy-hang.png is a still from his "hang" animation (draw_dougy.py). */
function DougyOnACloud() {
  const puffs = <><circle cx="222" cy="112" r="34" /><circle cx="232" cy="70" r="34" /><circle cx="276" cy="52" r="38" /><circle cx="318" cy="78" r="32" /><circle cx="324" cy="114" r="32" /><path d="M222 60h100v86H222z" /></>;
  return (
    <svg className="sorry-dougy" viewBox="0 0 420 170" role="img" aria-label="Dougy the orangutan, in a wizard hat, hanging off the side of a smiling cloud">
      <image href="/icon-cloud.svg" x="6" y="78" width="76" height="76" />
      <image href="/icon-cloud.svg" x="362" y="14" width="56" height="56" />
      <image href="/icon-cloud.svg" x="66" y="4" width="46" height="46" />
      <g fill="#2f2b18" stroke="#2f2b18" strokeWidth="9" strokeLinejoin="round">{puffs}</g>
      <g fill="#fff">{puffs}</g>
      <circle cx="252" cy="92" r="6" fill="#2f2b18" /><circle cx="298" cy="92" r="6" fill="#2f2b18" />
      <path d="M260 108q15 13 30 0" stroke="#2f2b18" strokeWidth="5" fill="none" strokeLinecap="round" />
      <image href="/buddies/dougy-hang.png" x="106" y="26" width="98.9" height="133.4" style={{ imageRendering: "pixelated" }} />
    </svg>
  );
}

/** "We're Sorry!" (JT, 2026-12-30): shown instead of the sign-up form to someone with no invite. Ask a friend, or type a code. */
export default function InviteGate({ from }: { from: "sign-up" | "welcome" }) {
  const [state, action] = useActionState<FormState, FormData>(enterInvite, {});
  return (
    <div className="invite-gate">
      <div className="sorry-sky" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element -- small local SVG */}
        {Array.from({ length: 12 }, (_, n) => <img key={n} src="/icon-cloud.svg" alt="" />)}
      </div>
      <DougyOnACloud />
      <h1 className={`sorry-title ${script.className}`}>We&apos;re Sorry!</h1>
      <p className="sorry-text">
        You can not enter Let&apos;s Sesh without a referral code from your friends at this time. We&apos;re so happy you want to
        join, so please go ask whoever told you about us for their referral code so you can see what the buzz is about!
      </p>
      <form className="auth-form" action={action}>
        <input type="hidden" name="from" value={from} />
        <label className="field">
          <span>Got a referral code? Type it, or paste the whole link</span>
          <input name="invite" required maxLength={200} autoCapitalize="characters" autoComplete="off" spellCheck={false} defaultValue={state.values?.invite} />
        </label>
        {state.error && <p className="form-error" role="alert">{state.error}</p>}
        <SubmitButton pendingText="Checking…">Use my code</SubmitButton>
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
