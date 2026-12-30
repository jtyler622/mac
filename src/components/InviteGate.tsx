"use client";

import { useActionState } from "react";
import Link from "next/link";
import { enterInvite } from "@/app/join/actions";
import SubmitButton from "@/components/SubmitButton";
import type { FormState } from "@/lib/forms";
import { Pacifico } from "next/font/google";
import ChibiCloud, { CloudDrawing, type CloudLook } from "./ChibiCloud";
import "./invite-gate.css";

const script = Pacifico({ weight: "400", subsets: ["latin"] });

/** The sky: look, width in px, and where its middle sits in % across and down. Phones get their own few, above and below the pop-up. */
const SKY: [CloudLook["shape"], CloudLook["face"], size: number, x: number, y: number][] = [
  ["puffy", "argh", 150, 9, 13], ["bumpy", "smile", 78, 21, 6], ["tall", "sad", 92, 20, 27], ["long", "dx", 128, 6, 36],
  ["round", "pout", 70, 18, 47], ["lopsided", "sob", 138, 9, 60], ["puffy", "uneasy", 62, 21, 66], ["bumpy", "frazzled", 120, 16, 82],
  ["round", "smile", 58, 4, 92], ["long", "smile", 86, 38, 4], ["tall", "frazzled", 62, 58, 4], ["round", "dx", 84, 80, 8],
  ["lopsided", "smile", 118, 94, 12], ["bumpy", "pout", 96, 83, 27], ["puffy", "sob", 72, 95, 35], ["tall", "argh", 136, 87, 49],
  ["long", "sad", 82, 96, 64], ["round", "frazzled", 104, 82, 72], ["puffy", "dx", 142, 93, 87], ["lopsided", "argh", 74, 77, 94],
  ["bumpy", "uneasy", 80, 60, 96], ["puffy", "smile", 60, 36, 96],
];
const PHONE_SKY: typeof SKY = [
  ["puffy", "argh", 92, 14, 5], ["bumpy", "smile", 60, 36, 3.2], ["round", "dx", 78, 58, 5.6], ["tall", "sob", 66, 86, 4],
  ["lopsided", "frazzled", 84, 14, 95.4], ["round", "pout", 58, 38, 96.8], ["long", "sad", 80, 61, 94.6], ["puffy", "dx", 76, 87, 96],
];

function Sky({ clouds, on }: { clouds: typeof SKY; on: "wide" | "phone" }) {
  return (
    <div className={`sorry-sky ${on}`} aria-hidden="true">
      {clouds.map(([shape, face, size, x, y], n) => <span key={n} style={{ width: size, left: `${x}%`, top: `${y}%` }}><ChibiCloud shape={shape} face={face} /></span>)}
    </div>
  );
}

/** Dougy holding on to the side of a cloud, with friends. dougy-hang.png is a still from his "hang" animation (draw_dougy.py). */
function DougyOnACloud() {
  const puffs = <><circle cx="222" cy="112" r="34" /><circle cx="232" cy="70" r="34" /><circle cx="276" cy="52" r="38" /><circle cx="318" cy="78" r="32" /><circle cx="324" cy="114" r="32" /><path d="M222 60h100v86H222z" /></>;
  return (
    <svg className="sorry-dougy" viewBox="0 0 420 170" role="img" aria-label="Dougy the orangutan, in a wizard hat, hanging off the side of a smiling cloud">
      <g transform="translate(2 82) scale(0.82)"><CloudDrawing shape="round" face="argh" /></g>
      <g transform="translate(362 6) scale(0.56)"><CloudDrawing shape="tall" face="dx" /></g>
      <g transform="translate(362 96) scale(0.5)"><CloudDrawing shape="bumpy" face="smile" /></g>
      <g transform="translate(42 6) scale(0.56)"><CloudDrawing shape="long" face="sad" /></g>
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
      <Sky clouds={SKY} on="wide" />
      <Sky clouds={PHONE_SKY} on="phone" />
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
